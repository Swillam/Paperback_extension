import {
    ChapterReadActionQueueProcessingResult,
    Form,
    MangaProgress,
    SourceManga,
    TrackedMangaChapterReadAction,
} from "@paperback/types";
import { MangaProgressForm } from "../forms/MangaProgressForm";
import { getKavitaUrl } from "../settings";
import { isChapterRead, readingStatusOf } from "../utils/chapters";
import { fetchJSON, sendChecked } from "../utils/CommonUtils";
import { toInt } from "../utils/numbers";
import { ChapterProvider } from "./ChapterProvider";

/**
 * Manages reading progress and chapter tracking
 */
export class ProgressProvider {
    private chapterProvider: ChapterProvider;

    constructor(chapterProvider: ChapterProvider) {
        this.chapterProvider = chapterProvider;
    }

    /**
     * Returns the form for managing manga reading progress
     */
    async getMangaProgressManagementForm(
        sourceManga: SourceManga,
    ): Promise<Form> {
        const chapters = await this.chapterProvider.getChapters(sourceManga);
        const progress = chapters.map(({ chapterId, additionalInfo }) => ({
            chapterId,
            pages: toInt(additionalInfo?.pages),
            pagesRead: toInt(additionalInfo?.pagesRead),
        }));

        return new MangaProgressForm(
            sourceManga,
            readingStatusOf(progress),
            new Set(
                progress
                    .filter((c) => isChapterRead(c.pages, c.pagesRead))
                    .map((c) => c.chapterId),
            ),
            chapters,
            () => this.chapterProvider.invalidateChapters(sourceManga.mangaId),
        );
    }

    /**
     * Gets the current reading progress for a manga
     */
    async getMangaProgress(
        sourceManga: SourceManga,
    ): Promise<MangaProgress | undefined> {
        try {
            const [result, chapters] = await Promise.all([
                fetchJSON<Kavita.Chapter>({
                    url: `${getKavitaUrl()}/Reader/continue-point?seriesId=${sourceManga.mangaId}`,
                    method: "GET",
                }),
                this.chapterProvider.getChapters(sourceManga),
            ]);

            const chapter = chapters.find(
                (chapter) => chapter.chapterId === `${result.id}`,
            );

            if (!chapter) {
                console.warn(
                    `Chapter not found for manga: ${sourceManga.mangaId}`,
                );
                return undefined;
            }

            return {
                sourceManga: sourceManga,
                lastReadChapter: chapter,
            };
        } catch (error) {
            console.log(`Error fetching manga progress: ${String(error)}`);
            return undefined;
        }
    }

    /**
     * Processes chapter read status updates to Kavita
     */
    async processChapterReadActionQueue(
        actions: TrackedMangaChapterReadAction[],
    ): Promise<ChapterReadActionQueueProcessingResult> {
        const successfulItems: string[] = [];
        const failedItems: string[] = [];

        for (const action of actions) {
            const chapterId = action.readChapter?.chapterId;
            if (!chapterId) {
                console.warn(
                    `Skipping chapter read action due to invalid or missing chapterId ('${chapterId ?? "undefined"}') for manga: ${action.sourceManga.mangaId}`,
                );
                failedItems.push(action.id);
                continue;
            }
            const mangaId = action.sourceManga.mangaId;

            try {
                const { pages, volumeId } = await this.getChapterPosition(
                    chapterId,
                    action.readChapter?.additionalInfo,
                );
                await sendChecked({
                    url: `${getKavitaUrl()}/Reader/progress`,
                    method: "POST",
                    body: {
                        volumeId,
                        chapterId: parseInt(chapterId),
                        pageNum: pages,
                        seriesId: parseInt(mangaId),
                        libraryId: toInt(
                            action.sourceManga.mangaInfo.additionalInfo
                                ?.libraryId,
                        ),
                        bookScrollId: null,
                        lastModifiedUtc: new Date().toISOString(),
                    },
                });
                successfulItems.push(action.id);
                this.chapterProvider.invalidateChapters(mangaId);
            } catch (error) {
                console.log(
                    `Error updating read status for ${mangaId}: ${String(error)}`,
                );
                failedItems.push(action.id);
            }
        }

        return {
            successfulItems,
            failedItems,
        };
    }

    /**
     * Page count and volume of a chapter. Kavita is asked when the chapter came
     * without them: sending page 0 would erase its progress instead of marking
     * it read.
     */
    private async getChapterPosition(
        chapterId: string,
        info: Record<string, string> | undefined,
    ): Promise<{ pages: number; volumeId: number }> {
        const pages = toInt(info?.pages);
        const volumeId = toInt(info?.volumeId);
        if (pages > 0 && volumeId > 0) return { pages, volumeId };

        const chapter = await fetchJSON<Kavita.Chapter>({
            url: `${getKavitaUrl()}/Series/chapter?chapterId=${chapterId}`,
            method: "GET",
        });
        if (!(chapter.pages > 0)) {
            throw new Error(`Unknown page count for chapter ${chapterId}`);
        }
        return { pages: chapter.pages, volumeId: chapter.volumeId };
    }
}
