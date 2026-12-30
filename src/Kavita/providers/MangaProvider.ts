import { SourceManga, Tag, TagSection } from "@paperback/types";
import { getKavitaApiKey, getKavitaUrl, getUseAgeRatings } from "../settings";
import { fetchJSON, KAVITA_PUBLICATION_STATUS } from "../utils/CommonUtils";
import { coverUrl } from "../utils/images";
import {
    buildSynopsis,
    secondaryTitles,
    seriesInfoLines,
} from "../utils/manga";
import { contentRatingFor } from "../utils/rating";

/**
 * Handles fetching manga details and information
 */
export class MangaProvider {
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

        const [seriesResult, seriesMetadata] = await Promise.all([
            fetchJSON<Kavita.SerieResponse>(seriesRequest),
            fetchJSON<Kavita.SerieMetadata>(metadataRequest),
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

        return {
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
    }
}
