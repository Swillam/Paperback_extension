import {
    DiscoverSection,
    DiscoverSectionItem,
    DiscoverSectionType,
    PagedResults,
    Request,
} from "@paperback/types";
import {
    getDiscoverOrder,
    getKavitaApiKey,
    getKavitaPageSizeNumber,
    getKavitaUrl,
    isDiscoverSectionEnabled,
} from "../settings";
import { fetchJSON } from "../utils/CommonUtils";
import {
    FILTER_COMBINATION,
    FILTER_COMPARISON,
    FILTER_FIELD,
    searchTagId,
} from "../utils/filters";
import { coverUrl } from "../utils/images";
import { fetchLibraries } from "../utils/libraries";
import { nextPageMetadata, pageFromMetadata } from "../utils/paging";
import {
    parseSmartFilterSectionId,
    SERIES_ENTITY_TYPE,
    smartFilterSectionId,
} from "../utils/smartFilters";
import { IconProvider } from "./IconProvider";
import { RatingProvider } from "./RatingProvider";

/**
 * Provides manga discover sections and content for the home page
 */
export class DiscoverProvider {
    constructor(
        private ratingProvider = new RatingProvider(),
        private iconProvider = new IconProvider(),
    ) {}

    /**
     * Returns configured discover sections based on user settings
     */
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        const builtIn: Record<string, DiscoverSection> = {
            ondeck: {
                id: "ondeck",
                title: "On Deck",
                type: DiscoverSectionType.featured,
            },
            latest_updates: {
                id: "latest_updates",
                title: "Latest Updates",
                type: DiscoverSectionType.chapterUpdates,
            },
            recently_added: {
                id: "recently_added",
                title: "Recently Added",
                type: DiscoverSectionType.simpleCarousel,
            },
            tag_sections: {
                id: "tag_sections",
                title: "Genres & Tags",
                type: DiscoverSectionType.genres,
            },
        };

        // The groups come in the order chosen in the settings
        const groups = await Promise.all(
            getDiscoverOrder()
                .filter(isDiscoverSectionEnabled)
                .map(async (group) => {
                    if (group === "libraries")
                        return await this.getLibrarySections();
                    if (group === "smart_filters") {
                        return await this.getSmartFilterSections();
                    }
                    return builtIn[group] ? [builtIn[group]] : [];
                }),
        );
        return groups.flat();
    }

    /**
     * One carousel per library (book libraries are not supported)
     */
    private async getLibrarySections(): Promise<DiscoverSection[]> {
        const libraries = await fetchLibraries();
        return libraries.map((library) => ({
            id: `${library.id}`,
            title: library.name,
            type: DiscoverSectionType.prominentCarousel,
        }));
    }

    /**
     * Genres, then tags: each opens a search filtered on it
     */
    private async getGenresAndTags(): Promise<
        PagedResults<DiscoverSectionItem>
    > {
        const groups = await Promise.all(
            ["genres", "tags"].map(async (group) => {
                const entries = await fetchJSON<Kavita.Genre[]>({
                    url: `${getKavitaUrl()}/Metadata/${group}`,
                    method: "GET",
                });
                return entries.map(({ id, title }): DiscoverSectionItem => ({
                    type: "genresCarouselItem",
                    searchQuery: {
                        title: "",
                        metadata: {
                            tags: {
                                [group]: {
                                    [searchTagId(group, id, title)]: "included",
                                },
                            },
                        },
                    },
                    name: title,
                }));
            }),
        );
        return { items: groups.flat(), metadata: undefined };
    }

    /**
     * Fetches content for a specific discover section
     */
    async getDiscoverSectionItems(
        section: DiscoverSection,
        metadata: Kavita.Metadata | undefined,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const sectionId = section.id;

        if (sectionId === "ondeck") {
            return this.getMangaListDiscoverSectionItems(section, metadata);
        }

        if (sectionId === "latest_updates") {
            return this.getLatestUpdatesDiscoverSectionItems(metadata);
        }

        if (sectionId === "recently_added") {
            return this.getRecentlyAddedDiscoverSectionItems(metadata);
        }

        if (sectionId === "tag_sections") {
            return this.getGenresAndTags();
        }

        if (parseSmartFilterSectionId(sectionId) !== undefined) {
            return this.getSmartFilterSectionItems(section, metadata);
        }

        return this.getLibrarySection(section, metadata);
    }

    /**
     * One carousel per series smart filter saved by the user in Kavita
     */
    private async getSmartFilterSections(): Promise<DiscoverSection[]> {
        try {
            const filters = await fetchJSON<Kavita.SmartFilter[]>({
                url: `${getKavitaUrl()}/Filter`,
                method: "GET",
            });

            return filters
                .filter((filter) => filter.entityType === SERIES_ENTITY_TYPE)
                .map((filter) => ({
                    id: smartFilterSectionId(filter.id),
                    title: filter.name,
                    type: DiscoverSectionType.simpleCarousel,
                }));
        } catch (error) {
            // Older Kavita versions have no smart filters: keep the other sections
            console.log(`Could not load the smart filters: ${String(error)}`);
            return [];
        }
    }

    /**
     * Runs a smart filter saved in Kavita
     */
    async getSmartFilterSectionItems(
        section: DiscoverSection,
        metadata: Kavita.Metadata | undefined,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const kavitaURL = getKavitaUrl();
        const filterId = parseSmartFilterSectionId(section.id);
        if (filterId === undefined) {
            throw new Error(`Unknown smart filter section: ${section.id}`);
        }

        const filters = await fetchJSON<Kavita.SmartFilter[]>({
            url: `${kavitaURL}/Filter`,
            method: "GET",
        });
        const smartFilter = filters.find((filter) => filter.id === filterId);
        if (!smartFilter) {
            throw new Error(
                `The smart filter "${section.title}" no longer exists`,
            );
        }

        // Kavita stores the filter encoded in a string: decode it into a filter DTO
        const decoded = await fetchJSON<object>({
            url: `${kavitaURL}/Filter/decode`,
            method: "POST",
            body: JSON.stringify({ encodedFilter: smartFilter.filter }),
        });

        const pageSize = getKavitaPageSizeNumber();
        const page = (metadata?.offset ?? 0) + 1;
        const [series, ratingOf, subtitleOf] = await Promise.all([
            fetchJSON<Kavita.SerieResponse[]>({
                url: `${kavitaURL}/Series/all-v2?PageNumber=${page}&PageSize=${pageSize}`,
                method: "POST",
                body: JSON.stringify(decoded),
            }),
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);

        const apiKey = getKavitaApiKey();
        return {
            items: series.map((manga) => ({
                type: "simpleCarouselItem",
                mangaId: `${manga.id}`,
                title: manga.name,
                subtitle: subtitleOf(manga.id),
                imageUrl: coverUrl(kavitaURL, manga.id, apiKey),
                contentRating: ratingOf(manga.id),
            })),
            metadata: nextPageMetadata(series.length, pageSize, page),
        };
    }

    /**
     * Fetches content for a specific library section
     */
    async getLibrarySection(
        section: DiscoverSection,
        metadata?: Kavita.Metadata,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const kavitaURL = getKavitaUrl();
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);

        const request: Request = {
            // The libraryId query parameter is ignored by Kavita: filter with a statement
            url: `${kavitaURL}/Series/all-v2?PageNumber=${page}&PageSize=${pageSize}`,
            body: JSON.stringify({
                id: 0,
                name: "all",
                statements: [
                    {
                        comparison: FILTER_COMPARISON.Equal,
                        field: FILTER_FIELD.libraries,
                        value: section.id,
                    },
                ],
                combination: FILTER_COMBINATION.And,
                sortOptions: {
                    sortField: 1,
                    isAscending: true,
                },
                limitTo: 0,
            }),
            method: "POST",
        };

        const [json, ratingOf, subtitleOf] = await Promise.all([
            fetchJSON<Kavita.SerieResponse[]>(request),
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);
        if (json === undefined) {
            throw new Error(`Failed to create results for ${section.title}`);
        }

        const mangas = json;

        if (mangas.length === 0) {
            return { items: [], metadata: undefined };
        }
        return {
            items: mangas.map((x) => ({
                type: "prominentCarouselItem",
                imageUrl: coverUrl(kavitaURL, x.id, getKavitaApiKey()),
                contentRating: ratingOf(x.id),
                mangaId: `${x.id}`,
                title: x.name,
                subtitle: subtitleOf(x.id),
            })),
            metadata: nextPageMetadata(mangas.length, pageSize, page),
        };
    }

    async getMangaListDiscoverSectionItems(
        section: DiscoverSection,
        metadata?: Kavita.Metadata,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const kavitaURL = getKavitaUrl();
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);

        const request = {
            url: `${kavitaURL}/Series/on-deck?PageNumber=${page}&PageSize=${pageSize}`,
            method: "POST",
        };
        const [json, ratingOf, subtitleOf] = await Promise.all([
            fetchJSON<Kavita.SerieResponse[]>(request),
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);
        if (json === undefined) {
            throw new Error(`Failed to create results for ${section.title}`);
        }

        return {
            items: json.map((x) => ({
                type: "featuredCarouselItem",
                imageUrl: coverUrl(kavitaURL, x.id, getKavitaApiKey()),
                contentRating: ratingOf(x.id),
                mangaId: `${x.id}`,
                title: x.name,
                // This kind of card has no subtitle
                supertitle: subtitleOf(x.id),
            })),
            metadata: nextPageMetadata(json.length, pageSize, page),
        };
    }

    /**
     * Fetches latest chapter updates for the updates section
     */
    async getLatestUpdatesDiscoverSectionItems(
        metadata?: Kavita.Metadata,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const kavitaURL = getKavitaUrl();
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);

        const chapterRequest = {
            url: `${kavitaURL}/Series/recently-updated-series?PageNumber=${page}&PageSize=${pageSize}`,
            method: "POST",
        };

        const [series, ratingOf, subtitleOf] = await Promise.all([
            fetchJSON<Kavita.RecentlyUpdatedResponse[]>(chapterRequest),
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);

        const nextMetadata = nextPageMetadata(series.length, pageSize, page);

        const items: DiscoverSectionItem[] = [];
        for (const serie of series) {
            const mangaId = serie.seriesId;

            const image = coverUrl(kavitaURL, mangaId, getKavitaApiKey());
            const title = serie.seriesName;
            const subtitle = subtitleOf(mangaId, serie.title);
            items.push({
                chapterId: `${serie.chapterId}`,
                mangaId: `${mangaId}`,
                title: title,
                subtitle: subtitle,
                imageUrl: image,
                contentRating: ratingOf(mangaId),
                publishDate: new Date(serie.created),
                type: "chapterUpdatesCarouselItem",
            });
        }

        return {
            items: items,
            metadata: nextMetadata,
        };
    }

    /**
     * Fetches recently added manga for display
     */
    async getRecentlyAddedDiscoverSectionItems(
        metadata: Kavita.Metadata | undefined,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        const kavitaURL = getKavitaUrl();
        const kavitaAPI = getKavitaApiKey();
        const pageSize = getKavitaPageSizeNumber();
        const page = pageFromMetadata(metadata);

        const request = {
            url: `${kavitaURL}/Series/recently-added-v2?PageNumber=${page}&PageSize=${pageSize}`,
            body: JSON.stringify({
                id: 0,
                name: "all",
                combination: 0,
                sortOptions: {
                    sortField: 1,
                    isAscending: true,
                },
                limitTo: 0,
            }),
            method: "POST",
        };

        const [json, ratingOf, subtitleOf] = await Promise.all([
            fetchJSON<Kavita.SerieResponse[]>(request),
            this.ratingProvider.getRatings(),
            this.iconProvider.getSubtitles(),
        ]);

        const items: DiscoverSectionItem[] = [];
        for (const manga of json) {
            const mangaId = manga.id;
            const title = manga.name;
            const image = coverUrl(kavitaURL, mangaId, kavitaAPI);
            items.push({
                mangaId: `${mangaId}`,
                title: title,
                subtitle: subtitleOf(mangaId),
                imageUrl: image,
                contentRating: ratingOf(mangaId),
                type: "simpleCarouselItem",
            });
        }
        return {
            items: items,
            metadata: nextPageMetadata(items.length, pageSize, page),
        };
    }
}
