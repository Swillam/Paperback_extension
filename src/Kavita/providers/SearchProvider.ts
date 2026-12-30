import {
    PagedResults,
    SearchResultItem,
    SortingOption,
    TagSection,
} from "@paperback/types";
import { KavitaSearchForm } from "../forms/KavitaSearchForm";
import {
    getKavitaApiKey,
    getKavitaEnableRecursiveSearch,
    getKavitaPageSizeNumber,
    getKavitaUrl,
} from "../settings";
import { fetchJSON } from "../utils/CommonUtils";
import {
    buildFilterPlan,
    FILTER_COMBINATION,
    FILTER_COMPARISON,
    FILTER_FIELD,
    findPeople,
    personStatements,
    searchTagId,
    type FilterPlan,
    type KavitaSearchQuery,
} from "../utils/filters";
import { coverUrl } from "../utils/images";
import { fetchLibraries } from "../utils/libraries";
import { nextPageMetadata, pageFromMetadata } from "../utils/paging";
import {
    fetchAllSeries,
    fetchSeriesPage,
    type SeriesSort,
} from "../utils/series";
import { getSortingOptionList, kavitaSortFor } from "../utils/sorting";
import { IconProvider } from "./IconProvider";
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
    constructor(
        private ratingProvider = new RatingProvider(),
        private iconProvider = new IconProvider(),
    ) {}

    private async fetchTagSections(
        libraries: Kavita.AllLibraries,
    ): Promise<TagSection[]> {
        const libraryParam =
            libraries.length > 0
                ? `?libraryIds=${libraries.map(({ id }) => id).join(",")}`
                : "";
        const fetchGroup = <T>(group: string) =>
            fetchJSON<T[]>({
                url: `${getKavitaUrl()}/Metadata/${group}${libraryParam}`,
                method: "GET",
            });

        const [genres, people, tags] = await Promise.all([
            fetchGroup<Kavita.Genre>("genres"),
            fetchGroup<Kavita.Contributor>("people"),
            fetchGroup<Kavita.Genre>("tags"),
        ]);

        // Kavita lists a person once per role: keep each name once
        const names = new Map<string, number>();
        for (const { id, name } of people) {
            if (!names.has(name)) names.set(name, id);
        }

        const toSection = (
            group: string,
            entries: Kavita.Genre[],
        ): TagSection => ({
            id: group,
            title: group,
            tags: entries.map(({ id, title }) => ({
                id: searchTagId(group, id, title),
                title,
            })),
        });
        return [
            toSection("genres", genres),
            toSection(
                "people",
                [...names].map(([title, id]) => ({ id, title })),
            ),
            toSection("tags", tags),
        ];
    }

    /**
     * Form of the search filters, showing the choices of the current search
     */
    async getAdvancedSearchForm(
        query: KavitaSearchQuery,
    ): Promise<KavitaSearchForm> {
        const libraries = await fetchLibraries();
        const tagSections = await this.fetchTagSections(libraries);

        return new KavitaSearchForm(
            query.metadata ?? {},
            libraries.map(({ id, name }) => ({ id: `${id}`, title: name })),
            tagSections,
        );
    }

    async getSortingOptions(): Promise<SortingOption[]> {
        return getSortingOptionList();
    }

    /**
     * Executes manga search with filters and returns results
     */
    async getSearchResults(
        query: KavitaSearchQuery,
        metadata: Kavita.Metadata | undefined,
        sortingOption?: SortingOption,
    ): Promise<PagedResults<SearchResultItem>> {
        const sort = kavitaSortFor(sortingOption?.id);
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);
        const plan = await this.planFor(query);
        // The person asked for is unknown: nothing to look for
        if (!plan) return { items: [], metadata: undefined };

        if (typeof query.title === "string" && query.title !== "") {
            let found = await this.findSeriesByTitle(query.title, sort);

            // Both a title and filters: keep the series that satisfy the two
            if (plan.main && found.length > 0) {
                const [matching, isKept] = await Promise.all([
                    fetchAllSeries(plan.main).then(seriesIds),
                    this.getPlanRestrictions(plan),
                ]);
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
        const [series, isKept] = await Promise.all([
            fetchSeriesPage(main, page, pageSize, sort),
            this.getPlanRestrictions(plan),
        ]);

        return {
            items: await this.toItems(series.filter((s) => isKept(s.id))),
            // Decided from what the server returned, before the removals
            metadata: nextPageMetadata(series.length, pageSize, page),
        };
    }

    /**
     * Requests to run for the choices of the search form, undefined when they
     * ask for a person Kavita does not know
     */
    private async planFor(
        query: KavitaSearchQuery,
    ): Promise<FilterPlan | undefined> {
        const plan = buildFilterPlan(query);
        const name = query.metadata?.person?.trim();
        if (!name) return plan;

        const people = await fetchJSON<Kavita.Contributor[]>({
            url: `${getKavitaUrl()}/Metadata/people`,
            method: "GET",
        });
        const ids = findPeople(people, name);
        if (ids.length === 0) return undefined;

        const person = {
            statements: personStatements(ids),
            combination: FILTER_COMBINATION.Or,
        };
        return plan.main ? { ...plan, person } : { ...plan, main: person };
    }

    /**
     * Conditions of a plan that Kavita cannot combine with the main request:
     * the series to remove, and the ones that must also match
     */
    private async getPlanRestrictions(
        plan: FilterPlan,
    ): Promise<(seriesId: number) => boolean> {
        const idsOf = async (group: FilterPlan["main"]) =>
            group ? seriesIds(await fetchAllSeries(group)) : undefined;
        const [excluded, required, person] = await Promise.all([
            idsOf(plan.excluded),
            idsOf(plan.required),
            idsOf(plan.person),
        ]);

        return (id) =>
            !excluded?.has(id) &&
            (required?.has(id) ?? true) &&
            (person?.has(id) ?? true);
    }

    private async toItems(series: FoundSeries[]): Promise<SearchResultItem[]> {
        const [ratingOf, subtitleOf] = await Promise.all([
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);
        const kavitaURL = getKavitaUrl();
        const apiKey = getKavitaApiKey();

        return series
            .filter(({ name }) => name)
            .map(({ id, name }) => ({
                title: name,
                subtitle: subtitleOf(id),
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

        const [result, named] = await Promise.all([
            fetchJSON<Kavita.SearchResponse>({
                url: `${getKavitaUrl()}/Search/search?queryString=${encodeURIComponent(text)}`,
                method: "GET",
            }),
            this.findSeriesByName(text, sort),
        ]);

        add(named);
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
            ...ids(result?.persons).map((id) => personStatements([id])),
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
}
