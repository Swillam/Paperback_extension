import { toInt } from "./numbers";

const FILE_EXTENSION = /\.(cbz|cbr|cb7|cbt|zip|rar|7z|tar|epub|pdf)$/i;

// Kavita uses this date when a chapter has no release date
const EMPTY_RELEASE_DATE = "0001-01-01T00:00:00";

/**
 * Removes a known archive/book extension from a file name (specials are named after their file).
 * Unknown extensions are left untouched instead of cutting arbitrary characters.
 */
export function stripFileExtension(name: string): string {
    return name.replace(FILE_EXTENSION, "");
}

/**
 * Display name of a regular chapter.
 */
export function chapterName(chapter: {
    number: string;
    range: string;
    titleName?: string | null;
}): string {
    if (chapter.number === chapter.range) return chapter.titleName ?? "";

    const range = chapter.range.replace(`${chapter.number}-`, "");
    return chapter.titleName ? `${range} - ${chapter.titleName}` : range;
}

/**
 * Release date of a chapter, falling back to its creation date.
 */
export function chapterDate(releaseDate: string, created: string): Date {
    return new Date(releaseDate === EMPTY_RELEASE_DATE ? created : releaseDate);
}

// Name of the volume holding the chapters without one, and number of a volume
// that is not cut in chapters
const NO_NUMBER = "-100000";

/**
 * Regular chapters in reading order. Kavita lists the chapters without a volume
 * first, while they mostly come after the volumes (volumes 1 to 10, then the
 * chapters 90, 91...). When the numbers never go back from a volume to the next,
 * they give the order, which also places a volume in the middle of the chapters.
 */
export function inReadingOrder<
    V extends { name: string; chapters: { number: string }[] },
>(volumes: V[]): { volume: V; chapter: V["chapters"][number] }[] {
    const isLoose = (volume: V) => volume.name === NO_NUMBER;
    const entries = [
        ...volumes.filter((volume) => !isLoose(volume)),
        ...volumes.filter(isLoose),
    ].flatMap((volume) =>
        volume.chapters.map((chapter: V["chapters"][number]) => ({
            volume,
            chapter,
        })),
    );

    const inVolumes = entries
        .filter(({ volume }) => !isLoose(volume))
        .map(({ chapter }) => parseFloat(chapter.number));
    const numbered = entries.every(
        ({ chapter }) =>
            chapter.number !== NO_NUMBER &&
            Number.isFinite(parseFloat(chapter.number)),
    );
    const continuous = inVolumes.every(
        (number, i) => i === 0 || number >= inVolumes[i - 1],
    );
    if (!numbered || !continuous) return entries;

    // Array.sort is stable: equal numbers keep their order
    return entries.sort(
        (a, b) => parseFloat(a.chapter.number) - parseFloat(b.chapter.number),
    );
}

/**
 * Chapters still to mark as read so that everything up to `chapterId` is, in
 * reading order. The specials have no place in that order: they only count when
 * the series has nothing else.
 */
export function unreadUpTo<
    T extends {
        chapterId: string;
        version?: string;
        additionalInfo?: Record<string, string>;
    },
>(chapters: T[], chapterId: string): T[] {
    const ordered = mainChapters(chapters);
    const last = ordered.findIndex((c) => c.chapterId === chapterId);
    return ordered.slice(0, last + 1).filter((c) => !isRead(c));
}

/**
 * The regular chapters, or the specials of a series with nothing else.
 */
export function mainChapters<T extends { version?: string }>(
    chapters: T[],
): T[] {
    const regular = chapters.filter((chapter) => !chapter.version);
    return regular.length > 0 ? regular : chapters;
}

function isRead(chapter: { additionalInfo?: Record<string, string> }): boolean {
    return isChapterRead(
        toInt(chapter.additionalInfo?.pages),
        toInt(chapter.additionalInfo?.pagesRead),
    );
}

export type ReadingStatus = "unread" | "reading" | "read";

/**
 * Reading status of a series: a chapter started but not finished is enough to
 * be "reading", so its progress is not taken for an unread series.
 */
export function readingStatusOf(
    chapters: { pages: number; pagesRead: number }[],
): ReadingStatus {
    if (!chapters.some((chapter) => chapter.pagesRead > 0)) return "unread";
    return chapters.every((c) => isChapterRead(c.pages, c.pagesRead))
        ? "read"
        : "reading";
}

/**
 * Last chapter read to the end, in reading order. The specials come after the
 * whole series and have their own numbers: they only count when there is
 * nothing else.
 */
export function lastReadChapter<
    T extends {
        version?: string;
        additionalInfo?: Record<string, string>;
    },
>(chapters: T[]): T | undefined {
    return mainChapters(chapters).filter(isRead).pop();
}

/**
 * A chapter is read once every page has been read.
 */
export function isChapterRead(pages: number, pagesRead: number): boolean {
    return pages > 0 && pagesRead >= pages;
}
