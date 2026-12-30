import { SourceManga, Tag, TagSection } from "@paperback/types";
import { getKavitaApiKey, getKavitaUrl, getUseAgeRatings } from "../settings";
import { fetchJSON, KAVITA_PUBLICATION_STATUS } from "../utils/CommonUtils";
import { seriesExtras } from "../utils/extras";
import { coverUrl } from "../utils/images";
import {
    buildSynopsis,
    contentTypeOf,
    secondaryTitles,
    seriesInfoLines,
} from "../utils/manga";
import { contentRatingFor } from "../utils/rating";
import {
    hasStripPages,
    hasWebtoonTag,
    WEBTOON_READER_MODE,
} from "../utils/webtoon";
import { ChapterProvider } from "./ChapterProvider";

/**
 * Handles fetching manga details and information
 */
export class MangaProvider {
    constructor(private chapterProvider: ChapterProvider) {}

    /**
     * Retrieves detailed information for a specific manga
     */
    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const kavitaAPI = getKavitaApiKey();
        const kavitaURL = getKavitaUrl();

        const seriesRequest = {
            url: `${kavitaURL}/Series/${mangaId}`,
            method: "GET",
        };
        const metadataRequest = {
            url: `${kavitaURL}/Series/metadata?seriesId=${mangaId}`,
            method: "GET",
        };

        const [seriesResult, seriesMetadata, related] = await Promise.all([
            fetchJSON<Kavita.SerieResponse>(seriesRequest),
            fetchJSON<Kavita.SerieMetadata>(metadataRequest),
            this.getRelatedSeries(mangaId),
        ]);

        const tagSections: TagSection[] = [];

        tagSections.push({
            id: "genres",
            title: "genres",
            tags: seriesMetadata.genres as Tag[],
        });

        tagSections.push({
            id: "tags",
            title: "tags",
            tags: seriesMetadata.tags as Tag[],
        });

        const artists = [];
        for (const penciller of seriesMetadata.pencillers) {
            artists.push(penciller.name);
        }

        const authors = [];
        for (const writer of seriesMetadata.writers) {
            authors.push(writer.name);
        }

        const sourceManga: SourceManga = {
            mangaId: mangaId,
            mangaInfo: {
                primaryTitle: seriesResult.name,
                secondaryTitles: secondaryTitles(seriesResult.name, [
                    seriesResult.localizedName,
                    seriesResult.originalName,
                    seriesResult.sortName,
                ]),
                thumbnailUrl: coverUrl(kavitaURL, mangaId, kavitaAPI),
                author: authors.join(", "),
                artist: artists.join(", "),
                synopsis: buildSynopsis(
                    seriesMetadata.summary,
                    seriesInfoLines(seriesMetadata),
                ),
                status:
                    KAVITA_PUBLICATION_STATUS[
                        seriesMetadata.publicationStatus
                    ] ?? "Unknown",
                tagGroups: tagSections,
                contentRating: contentRatingFor(
                    getUseAgeRatings() ? seriesMetadata.ageRating : undefined,
                ),
                shareUrl: `${kavitaURL}/title/${mangaId}`,
                contentType: contentTypeOf(seriesResult.format),
                extras: seriesExtras(
                    seriesMetadata,
                    related,
                    kavitaURL,
                    kavitaAPI,
                ),
                rating: seriesResult.userRating,
                artworkUrls:
                    /*artworkUrls.length > 0 ? artworkUrls :*/ undefined,
                additionalInfo: {
                    libraryId: `${seriesResult.libraryId}`,
                    // Language of the chapters that have none of their own
                    language: seriesMetadata.language ?? "",
                    // Lets the update check skip the series until a chapter is added
                    ...(seriesResult.lastChapterAddedUtc
                        ? {
                              latestUploadedChapter:
                                  seriesResult.lastChapterAddedUtc,
                          }
                        : {}),
                },
            },
        };

        // A book has no pages to measure
        if (sourceManga.mangaInfo.contentType === "novel") return sourceManga;

        sourceManga.mangaInfo.isWebtoon = await this.isWebtoon(
            sourceManga,
            seriesResult.libraryId,
            [
                ...(seriesMetadata.genres as Kavita.Genre[]),
                ...(seriesMetadata.tags as Kavita.Genre[]),
            ],
        );
        return sourceManga;
    }

    // Sequels, spin-offs...: the title page does without them on an error
    private async getRelatedSeries(
        mangaId: string,
    ): Promise<Partial<Kavita.RelatedSeries>> {
        try {
            return await fetchJSON<Kavita.RelatedSeries>({
                url: `${getKavitaUrl()}/Series/all-related?seriesId=${mangaId}`,
                method: "GET",
            });
        } catch (error) {
            console.log(`Could not load the related series: ${String(error)}`);
            return {};
        }
    }

    /**
     * Whether Paperback must scroll the pages vertically: the series is tagged as
     * a webtoon, or is read as one in Kavita, or its first chapter is made of
     * long strips. The user can still choose otherwise in Paperback.
     */
    private async isWebtoon(
        sourceManga: SourceManga,
        libraryId: number,
        tags: { title: string }[],
    ): Promise<boolean> {
        if (hasWebtoonTag(tags)) return true;

        const url = getKavitaUrl();
        const optional = async <T>(request: Promise<T>) => {
            try {
                return await request;
            } catch (error) {
                console.log(`Webtoon check failed: ${String(error)}`);
                return undefined;
            }
        };
        const [profile, chapters] = await Promise.all([
            optional(
                fetchJSON<Kavita.ReadingProfile>({
                    url: `${url}/reading-profile/${libraryId}/${sourceManga.mangaId}`,
                    method: "GET",
                }),
            ),
            // Paperback asks for them right after: they are kept until then
            optional(this.chapterProvider.getChapters(sourceManga)),
        ]);
        if (profile?.readerMode === WEBTOON_READER_MODE) return true;
        if (!chapters?.length) return false;

        const info = await optional(
            fetchJSON<Kavita.ChapterInfo>({
                url: `${url}/Reader/chapter-info?chapterId=${chapters[0].chapterId}&includeDimensions=true`,
                method: "GET",
            }),
        );
        return hasStripPages(info?.pageDimensions ?? []);
    }
}
