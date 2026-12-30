import {
    PagedResults,
    SearchFilter,
    SearchQuery,
    SearchResultItem,
    SortingOption,
    Tag,
    TagSection,
} from "@paperback/types";
import {
    getKavitaApiKey,
    getKavitaEnableRecursiveSearch,
    getKavitaPageSizeNumber,
    getKavitaUrl,
} from "../settings";
import { fetchJSON } from "../utils/CommonUtils";
import {
    ANY_VALUE,
    buildFilterPlan,
    FILTER_COMBINATION,
    FILTER_COMPARISON,
    FILTER_FIELD,
    PUBLICATION_STATUS_OPTIONS,
    READ_STATE_OPTIONS,
    searchTagId,
    type FilterPlan,
} from "../utils/filters";
import { coverUrl } from "../utils/images";
import { nextPageMetadata, pageFromMetadata } from "../utils/paging";
import {
    fetchAllSeries,
    fetchSeriesPage,
    type SeriesSort,
} from "../utils/series";
import { getSortingOptionList, kavitaSortFor } from "../utils/sorting";
import { RatingProvider } from "./RatingProvider";

interface FoundSeries {
    id: number;
    name: string;
}

function seriesIds(series: FoundSeries[]): Set<number> {
    return new Set(series.map(({ id }) => id));
}

/**
 * Handles manga search functionality and filters
 */
export class SearchProvider {
    constructor(private ratingProvider = new RatingProvider()) {}

    /**
     * Returns tag sections for manga search filters
     */
    async getSearchTags(): Promise<TagSection[]> {
        const kavitaURL = getKavitaUrl();

        const includeLibraryIds: string[] = [];

        const libraryRequest = {
            url: `${kavitaURL}/Library/libraries`,
            method: "GET",
        };

        const libraryResult =
            await fetchJSON<Kavita.AllLibraries>(libraryRequest);

        for (const library of libraryResult) {
            if (library.type === 2) continue;
            includeLibraryIds.push(library.id.toString());
        }

        const tagNames: string[] = ["genres", "people", "tags"];
        const tagSections: TagSection[] = [];

        for (const tagName of tagNames) {
            const libraryParam =
                includeLibraryIds.length > 0
                    ? `?libraryIds=${includeLibraryIds.join(",")}`
                    : "";
            const request = {
                url: `${kavitaURL}/Metadata/${tagName}${libraryParam}`,
                method: "GET",
            };

            const tags: Tag[] = [];

            if (tagName === "people") {
                const result = await fetchJSON<Kavita.Contributor[]>(request);
                const names: string[] = [];
                for (const item of result) {
                    if (!names.includes(item.name)) {
                        names.push(item.name);
                        tags.push({
                            id: searchTagId(tagName, item.id, item.name),
                            title: item.name,
                        });
                    }
                }
            } else {
                const result = await fetchJSON<Kavita.Genre[]>(request);
                for (const item of result) {
                    tags.push({
                        id: searchTagId(tagName, item.id, item.title),
                        title: item.title,
                    });
                }
            }

            tagSections.push({
                id: tagName,
                title: tagName,
                tags: tags,
            });
        }

        return tagSections;
    }

    /**
     * Builds search filter UI components
     */
    async getSearchFilters(): Promise<SearchFilter[]> {
        const filters: SearchFilter[] = [];

        const libraries = await fetchJSON<Kavita.AllLibraries>({
            url: `${getKavitaUrl()}/Library/libraries`,
            method: "GET",
        });
        filters.push({
            id: "library",
            type: "dropdown",
            options: [
                { id: ANY_VALUE, value: "Any" },
                ...libraries
                    .filter((library) => library.type !== 2)
                    .map((library) => ({
                        id: `${library.id}`,
                        value: library.name,
                    })),
            ],
            value: ANY_VALUE,
            title: "Library",
        });
        filters.push({
            id: "status",
            type: "dropdown",
            options: [
                { id: ANY_VALUE, value: "Any" },
                ...PUBLICATION_STATUS_OPTIONS,
            ],
            value: ANY_VALUE,
            title: "Publication Status",
        });
        filters.push({
            id: "readState",
            type: "dropdown",
            options: [{ id: ANY_VALUE, value: "Any" }, ...READ_STATE_OPTIONS],
            value: ANY_VALUE,
            title: "Read State",
        });

        filters.push({
            id: "includeOperator",
            type: "dropdown",
            options: [
                { id: "AND", value: "AND" },
                { id: "OR", value: "OR" },
            ],
            value: "AND",
            title: "Include Operator",
        });

        filters.push({
            id: "excludeOperator",
            type: "dropdown",
            options: [
                { id: "AND", value: "AND" },
                { id: "OR", value: "OR" },
            ],
            value: "OR",
            title: "Exclude Operator",
        });

        const tags = await this.getSearchTags();
        for (const tag of tags) {
            filters.push({
                type: "multiselect",
                options: tag.tags.map((x) => ({ id: x.id, value: x.title })),
                id: "tags-" + tag.id,
                allowExclusion: true,
                title: tag.title,
                value: {},
                allowEmptySelection: true,
                maximum: undefined,
            });
        }

        return filters;
    }

    async getSortingOptions(): Promise<SortingOption[]> {
        return getSortingOptionList();
    }

    /**
     * Executes manga search with filters and returns results
     */
    async getSearchResults(
        query: SearchQuery,
        metadata: Kavita.Metadata | undefined,
        sortingOption?: SortingOption,
    ): Promise<PagedResults<SearchResultItem>> {
        const sort = kavitaSortFor(sortingOption?.id);
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);
        const plan = buildFilterPlan(query);

        if (typeof query.title === "string" && query.title !== "") {
            let found = await this.findSeriesByTitle(query.title, sort);

            // Both a title and filters: keep the series that satisfy the two
            if (plan.main && found.length > 0) {
                const matching = seriesIds(await fetchAllSeries(plan.main));
                const isKept = await this.getPlanRestrictions(plan);
                found = found.filter(
                    (series) => matching.has(series.id) && isKept(series.id),
                );
            }

            // The whole list is known here: page through it on our side
            return {
                items: await this.toItems(
                    found.slice((page - 1) * pageSize, page * pageSize),
                ),
                metadata:
                    found.length > page * pageSize
                        ? { offset: page }
                        : undefined,
            };
        }

        // Nothing typed and nothing selected: browse everything with the chosen sort
        const main = plan.main ?? {
            statements: [],
            combination: FILTER_COMBINATION.And,
        };
        const series = await fetchSeriesPage(main, page, pageSize, sort);
        const isKept = await this.getPlanRestrictions(plan);

        return {
            items: await this.toItems(series.filter((s) => isKept(s.id))),
            // Decided from what the server returned, before the removals
            metadata: nextPageMetadata(series.length, pageSize, page),
        };
    }

    /**
     * Conditions of a plan that Kavita cannot combine with the main request:
     * the series to remove, and the ones that must also match
     */
    private async getPlanRestrictions(
        plan: FilterPlan,
    ): Promise<(seriesId: number) => boolean> {
        const excluded = plan.excluded
            ? seriesIds(await fetchAllSeries(plan.excluded))
            : undefined;
        const required = plan.required
            ? seriesIds(await fetchAllSeries(plan.required))
            : undefined;

        return (id) => !excluded?.has(id) && (required?.has(id) ?? true);
    }

    private async toItems(series: FoundSeries[]): Promise<SearchResultItem[]> {
        const ratingOf = await this.ratingProvider.getRatings();
        const kavitaURL = getKavitaUrl();
        const apiKey = getKavitaApiKey();

        return series
            .filter(({ name }) => name)
            .map(({ id, name }) => ({
                title: name,
                imageUrl: coverUrl(kavitaURL, id, apiKey),
                contentRating: ratingOf(id),
                mangaId: `${id}`,
            }));
    }

    /**
     * Every series found by a text, each of them once.
     *
     * Search/search stops at 15 series: the series whose name contains the text
     * are asked from the filter endpoint, without that limit (and in the chosen
     * sort). The ones Search/search found by another name (original,
     * localized...) come after, then the ones of the matching people, genres
     * and tags when the recursive search is on.
     */
    private async findSeriesByTitle(
        text: string,
        sort: SeriesSort,
    ): Promise<FoundSeries[]> {
        const found = new Map<number, FoundSeries>();
        const add = (series: FoundSeries[]) => {
            for (const { id, name } of series) {
                if (name && !found.has(id)) found.set(id, { id, name });
            }
        };

        const result = await fetchJSON<Kavita.SearchResponse>({
            url: `${getKavitaUrl()}/Search/search?queryString=${encodeURIComponent(text)}`,
            method: "GET",
        });

        add(await this.findSeriesByName(text, sort));
        add(
            (result?.series ?? []).map(({ seriesId, name }) => ({
                id: seriesId,
                name,
            })),
        );

        if (getKavitaEnableRecursiveSearch()) {
            for (const statements of this.relatedStatements(result)) {
                add(
                    await fetchAllSeries({
                        statements,
                        combination: FILTER_COMBINATION.Or,
                    }),
                );
            }
        }

        return [...found.values()];
    }

    /**
     * One filter per person, genre and tag found by Search/search. Kavita
     * filters them by id, not by name.
     */
    private relatedStatements(
        result: Kavita.SearchResponse | undefined,
    ): Kavita.FilterStatementDto[][] {
        const ids = (items: unknown[] | undefined): number[] =>
            (items ?? [])
                .map((item) => (item as { id?: number }).id ?? 0)
                .filter((id) => id !== 0);
        const contains = (field: number) => (id: number) => [
            {
                comparison: FILTER_COMPARISON.Contains,
                field,
                value: `${id}`,
            },
        ];

        return [
            ...ids(result?.persons).map((id) =>
                this.createSearchQuery(`${id}`),
            ),
            ...ids(result?.genres).map(contains(FILTER_FIELD.genres)),
            ...ids(result?.tags).map(contains(FILTER_FIELD.tags)),
        ];
    }

    /**
     * Series whose name contains the text
     */
    private async findSeriesByName(
        text: string,
        sort: SeriesSort,
    ): Promise<Kavita.SerieResponse[]> {
        try {
            return await fetchAllSeries(
                {
                    statements: [
                        {
                            comparison: FILTER_COMPARISON.Matches,
                            field: FILTER_FIELD.seriesName,
                            value: text,
                        },
                    ],
                    combination: FILTER_COMBINATION.And,
                },
                sort,
            );
        } catch (error) {
            // Keep the Search/search results if this Kavita cannot filter on names
            console.log(`Name search failed: ${String(error)}`);
            return [];
        }
    }

    /**
     * Creates filter statements for person-based recursive search
     */
    createSearchQuery(value: string): Kavita.FilterStatementDto[] {
        const searchQuery: Kavita.FilterStatementDto[] = [];
        const personFields = [
            FILTER_FIELD.characters,
            FILTER_FIELD.publisher,
            FILTER_FIELD.editor,
            FILTER_FIELD.coverArtist,
            FILTER_FIELD.letterer,
            FILTER_FIELD.colorist,
            FILTER_FIELD.inker,
            FILTER_FIELD.penciller,
            FILTER_FIELD.writers,
        ];

        for (const field of personFields) {
            searchQuery.push({
                comparison: FILTER_COMPARISON.Contains,
                field: field,
                value: value,
            });
        }
        return searchQuery;
    }
}
