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
    const regular = chapters.filter((chapter) => !chapter.version);
    return (regular.length > 0 ? regular : chapters)
        .filter((chapter) =>
            isChapterRead(
                toInt(chapter.additionalInfo?.pages),
                toInt(chapter.additionalInfo?.pagesRead),
            ),
        )
        .pop();
}

/**
 * A chapter is read once every page has been read.
 */
export function isChapterRead(pages: number, pagesRead: number): boolean {
    return pages > 0 && pagesRead >= pages;
}
