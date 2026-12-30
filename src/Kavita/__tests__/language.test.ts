import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChapterProvider } from "../providers/ChapterProvider";
import { getDefaultLanguage } from "../settings";
import { normalizeLanguage } from "../utils/language";

let state: Record<string, unknown>;
let sent: string[];
let languages: (string | null)[];
let seriesLanguage: string | null;
let metadataStatus: number;

beforeEach(() => {
    state = { kavita_url: "http://kavita", kavita_apikey: "key" };
    sent = [];
    languages = [null];
    seriesLanguage = null;
    metadataStatus = 200;
    vi.stubGlobal("Application", {
        getState: (key: string) => state[key],
        scheduleRequest: ({ url }: { url: string }) => {
            sent.push(url);
            if (url.includes("/Series/metadata")) {
                return Promise.resolve([
                    { status: metadataStatus },
                    JSON.stringify({ language: seriesLanguage }),
                ]);
            }
            const chapters = languages.map((language, i) => ({
                id: i + 1,
                number: `${i + 1}`,
                range: `${i + 1}`,
                pages: 10,
                pagesRead: 0,
                isSpecial: false,
                releaseDate: "2024-01-01T00:00:00",
                created: "2024-01-01T00:00:00",
                language,
            }));
            return Promise.resolve([
                { status: 200 },
                JSON.stringify([{ id: 1, name: "1", chapters }]),
            ]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

async function chapterLanguages(
    additionalInfo?: Record<string, string>,
): Promise<string[]> {
    const chapters = await new ChapterProvider(() =>
        Promise.resolve("Bearer t"),
    ).getChapters({
        mangaId: "5",
        mangaInfo: { additionalInfo },
    } as never);
    return chapters.map((chapter) => chapter.langCode);
}

describe("normalizeLanguage", () => {
    it("drops a region that repeats the language, keeps the others", () => {
        expect(normalizeLanguage("fr-FR")).toBe("fr");
        expect(normalizeLanguage(" fr ")).toBe("fr");
        expect(normalizeLanguage("pt-BR")).toBe("pt-BR");
        expect(normalizeLanguage("zh-Hant")).toBe("zh-Hant");
        expect(normalizeLanguage("")).toBeUndefined();
        expect(normalizeLanguage(null)).toBeUndefined();
    });
});

describe("chapter language", () => {
    it("is the one of the chapter, without asking for the series", async () => {
        languages = ["en", "fr-FR"];
        expect(await chapterLanguages()).toEqual(["en", "fr"]);
        expect(sent).toHaveLength(1);
    });

    it("falls back to the series for the chapters without one", async () => {
        languages = [null, "en", ""];
        seriesLanguage = "fr-FR";
        expect(await chapterLanguages()).toEqual(["fr", "en", "fr"]);
    });

    it("uses the language saved with the series instead of a request", async () => {
        expect(await chapterLanguages({ language: "fr" })).toEqual(["fr"]);
        expect(sent).toHaveLength(1);
    });

    it("is the default one when Kavita knows none", async () => {
        expect(await chapterLanguages()).toEqual(["en"]);
        state["kavita_default_language"] = ["fr"];
        expect(await chapterLanguages()).toEqual(["fr"]);
        expect(await chapterLanguages({ language: "" })).toEqual(["fr"]);
    });

    it("still lists the chapters when the series request fails", async () => {
        metadataStatus = 500;
        expect(await chapterLanguages()).toEqual(["en"]);
    });

    it("ignores an unknown default", () => {
        state["kavita_default_language"] = ["xx"];
        expect(getDefaultLanguage()).toBe("en");
    });
});
