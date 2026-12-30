// Genres and tags of the series drawn as one long strip
const WEBTOON_TAG = /^(webtoons?|long[ -]?strip)$/i;

// Kavita ReaderMode of a series read as a webtoon
export const WEBTOON_READER_MODE = 2;

// From this height for a width of 1, a page is a piece of strip. A manga page
// is around 1.4 to 1.6, and the strips measured were all above 4
const STRIP_RATIO = 2;

/**
 * Whether a genre or a tag says that the series is a webtoon
 */
export function hasWebtoonTag(tags: { title: string }[]): boolean {
    return tags.some(({ title }) => WEBTOON_TAG.test(title.trim()));
}

/**
 * Whether at least half of the pages are long strips. Strips cut in short
 * pieces look like normal pages: only the tag can tell for them.
 */
export function hasStripPages(
    pages: { width: number; height: number }[],
): boolean {
    const measured = pages.filter(
        ({ width, height }) => width > 0 && height > 0,
    );
    const strips = measured.filter(
        ({ width, height }) => height / width >= STRIP_RATIO,
    );
    return measured.length > 0 && strips.length * 2 >= measured.length;
}
