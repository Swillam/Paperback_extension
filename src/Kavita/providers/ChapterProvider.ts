import {
    Chapter,
    ChapterDetails,
    SourceManga,
    UpdateManager,
    URL,
} from "@paperback/types";
import {
    getDefaultLanguage,
    getKavitaApiKey,
    getKavitaUrl,
    getOptimizeUpdates,
    getSkipNewThreshold,
    getSkipStatuses,
    getSkipUnreadThreshold,
} from "../settings";
import {
    chapterDate,
    chapterName,
    inReadingOrder,
    stripFileExtension,
} from "../utils/chapters";
import { fetchJSON, sendRequest } from "../utils/CommonUtils";
import { normalizeLanguage } from "../utils/language";
import { EPUB_FORMAT } from "../utils/manga";
import { TtlCache } from "../utils/TtlCache";
import { chunk, shouldRefreshChapters } from "../utils/updates";

// Series checked per request when looking for new chapters
const UPDATE_CHECK_BATCH_SIZE = 100;

const CHAPTER_CACHE_TTL_MS = 10_000;

/**
 * Handles fetching and processing of manga chapters
 */
export class ChapterProvider {
    // The app asks for the chapters of a series several times in a row
    // (chapter list, progress, progress form): avoid hitting the server each time
    private chapterCache = new TtlCache<Chapter[]>(CHAPTER_CACHE_TTL_MS);

    // Gives the Authorization header of the files Paperback downloads itself
    constructor(private authorize: () => Promise<string>) {}

    /**
     * Forgets the cached chapters of a series, to call after changing its progress
     */
    invalidateChapters(mangaId: string): void {
        this.chapterCache.delete(mangaId);
    }

    /**
     * Fetches chapters for a manga, optionally updating metadata
     */
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const cached = this.chapterCache.get(sourceManga.mangaId);
        // Paperback refuses the chapters that do not carry the very object it sent,
        // and the cached ones may come from another call
        if (cached) return cached.map((c) => ({ ...c, sourceManga }));

        const chapters = await this.fetchChapters(sourceManga);
        this.chapterCache.set(sourceManga.mangaId, chapters);
        return [...chapters];
    }

    private async fetchChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const kavitaUrl = getKavitaUrl();
        const mangaId = sourceManga.mangaId;

        const request = {
            url: new URL(kavitaUrl)
                .addPathComponent("Series")
                .addPathComponent("volumes")
                .setQueryItem("seriesId", mangaId)
                .toString(),
            method: "GET",
        };

        const result = await fetchJSON<Kavita.ChapterResponse>(request);

        const seriesLanguage = result.some((volume) =>
            volume.chapters.some((c) => !normalizeLanguage(c.language)),
        )
            ? await this.getSeriesLanguage(sourceManga)
            : getDefaultLanguage();

        const chapters: Chapter[] = [],
            specials: Chapter[] = [];

        let i = 0;
        let j = 1;
        const ofKind = (isSpecial: boolean) =>
            inReadingOrder(
                result.map((volume) => ({
                    ...volume,
                    chapters: volume.chapters.filter(
                        (chapter) => chapter.isSpecial === isSpecial,
                    ),
                })),
            );
        for (const { volume, chapter } of [...ofKind(false), ...ofKind(true)]) {
            const name = chapterName(chapter);
            const title = stripFileExtension(chapter.range);
            const time = chapterDate(chapter.releaseDate, chapter.created);

            const item: Chapter = {
                chapterId: `${chapter.id}`,
                sourceManga,
                title: chapter.isSpecial ? title : name,
                // Specials all have the number -100000: count them instead
                chapNum: chapter.isSpecial
                    ? j++
                    : chapter.number === "-100000"
                      ? 1
                      : parseFloat(chapter.number),
                volume: chapter.isSpecial
                    ? 0
                    : volume.name === "-100000"
                      ? 0
                      : parseFloat(volume.name), // assign both special and chapters w/o volumes w/ volume 0 as it's hidden by paperback,
                langCode: normalizeLanguage(chapter.language) ?? seriesLanguage,
                version: `${chapter.isSpecial ? "Specials · " : ""}`,
                publishDate: time,
                sortingIndex: i,
                additionalInfo: {
                    pages: `${chapter.pages}`,
                    pagesRead: `${chapter.pagesRead}`,
                    volumeId: `${volume.id}`,
                },
            };

            i++;

            if (chapter.isSpecial) specials.push(item);
            else chapters.push(item);
        }

        return chapters.concat(specials);
    }

    /**
     * Language of the chapters without one: the one of their series, else the
     * default language of the settings
     */
    private async getSeriesLanguage(sourceManga: SourceManga): Promise<string> {
        let language: string | null | undefined =
            sourceManga.mangaInfo.additionalInfo?.language;

        // Series saved before 1.1.1, or coming from a list
        if (language === undefined) {
            try {
                const metadata = await fetchJSON<Kavita.SerieMetadata>({
                    url: `${getKavitaUrl()}/Series/metadata?seriesId=${sourceManga.mangaId}`,
                    method: "GET",
                });
                language = metadata.language;
            } catch (error) {
                console.log(
                    `Could not load the series language: ${String(error)}`,
                );
            }
        }
        return normalizeLanguage(language) ?? getDefaultLanguage();
    }

    /**
     * Gets page details for a specific chapter
     */
    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const chapterId = chapter.chapterId;
        const mangaId = chapter.sourceManga.mangaId;
        const kavitaURL = getKavitaUrl();
        const kavitaAPI = getKavitaApiKey();

        const request = {
            url: `${kavitaURL}/Series/chapter?chapterId=${chapterId}`,
            method: "GET",
        };

        const result = await fetchJSON<Kavita.Chapter>(request);
        if (result.files?.[0]?.format === EPUB_FORMAT) {
            return this.getBook(chapterId, mangaId, result.files.length);
        }

        const pages: string[] = [];
        for (let i = 0; i < result.pages; i++) {
            pages.push(
                `FAKE*/${i}?*REAL*${kavitaURL}/Reader/image?chapterId=${chapterId}&page=${i}&apiKey=${kavitaAPI}&extractPdf=true`,
            );
        }

        const chapterDetails: ChapterDetails = {
            id: chapterId,
            mangaId: mangaId,
            pages: pages,
        };
        return chapterDetails;
    }

    /**
     * A chapter made of text: the EPUB file itself, for the reader of Paperback
     */
    private async getBook(
        chapterId: string,
        mangaId: string,
        fileCount: number,
    ): Promise<ChapterDetails> {
        // Kavita would send them together in a zip file
        if (fileCount > 1) {
            throw new Error(
                "This book is split in several files, which Paperback cannot open",
            );
        }

        const url = `${getKavitaUrl()}/Download`;
        // A small request first: a refused download would only show an
        // unreadable book
        const [{ status }] = await sendRequest({
            url: `${url}/chapter-size?chapterId=${chapterId}`,
            method: "GET",
        });
        if (status === 403) {
            throw new Error(
                'Your Kavita account needs the "Download" role to read books',
            );
        }

        return {
            type: "file",
            format: "epub",
            id: chapterId,
            mangaId,
            request: {
                url: `${url}/chapter?chapterId=${chapterId}`,
                method: "GET",
                headers: { Authorization: await this.authorize() },
            },
        };
    }

    /**
     * Processes titles for updates
     */
    async processTitlesForUpdates(updateManager: UpdateManager): Promise<void> {
        // Turned off by the user: let Paperback check every series itself
        if (!getOptimizeUpdates()) return;

        const skipUnread = getSkipUnreadThreshold();
        const skipNew = getSkipNewThreshold();
        const skipStatuses = getSkipStatuses();

        const sourceManga = updateManager.getQueuedItems();
        const mangaMap = new Map(sourceManga.map((m) => [m.mangaId, m]));
        const skipUpdate: string[] = [];

        // One request per batch of series instead of one per series
        for (const batch of chunk(
            [...mangaMap.keys()],
            UPDATE_CHECK_BATCH_SIZE,
        )) {
            const seriesIds = batch
                .map((id) => parseInt(id))
                .filter((id) => Number.isFinite(id));

            let series: Kavita.SerieResponse[];
            try {
                series = await fetchJSON<Kavita.SerieResponse[]>({
                    url: `${getKavitaUrl()}/Series/series-by-ids`,
                    method: "POST",
                    body: JSON.stringify({ seriesIds }),
                });
            } catch (error) {
                // Let Paperback's default flow check these series
                console.log(
                    `Update check failed for a batch: ${String(error)}`,
                );
                continue;
            }

            // Kavita leaves out the series that do not exist or are not accessible
            const apiMarkers = new Map(
                series.map((s) => [`${s.id}`, s.lastChapterAddedUtc]),
            );

            for (const mangaId of batch) {
                const manga = mangaMap.get(mangaId);
                const refresh = shouldRefreshChapters({
                    storedMarker:
                        manga?.mangaInfo?.additionalInfo?.latestUploadedChapter,
                    apiMarker: apiMarkers.get(mangaId),
                    unreadChapterCount: manga?.unreadChapterCount,
                    newChapterCount: manga?.newChapterCount,
                    chapterCount: manga?.chapterCount,
                    status: manga?.mangaInfo?.status,
                    skipUnread,
                    skipNew,
                    skipStatuses,
                });
                if (!refresh) skipUpdate.push(mangaId);
            }
        }

        for (const mangaId of skipUpdate) {
            await updateManager.setNewChapters(mangaId, []);
        }
    }
}
