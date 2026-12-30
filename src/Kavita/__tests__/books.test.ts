import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChapterProvider } from "../providers/ChapterProvider";
import { MangaProvider } from "../providers/MangaProvider";

const EPUB = 3;
const PDF = 4;

let files: { format: number }[];
let downloadStatus: number;
let sent: string[];

beforeEach(() => {
    files = [{ format: EPUB }];
    downloadStatus = 200;
    sent = [];
    vi.stubGlobal("Application", {
        getState: (key: string) =>
            ({ kavita_url: "http://kavita", kavita_apikey: "key" })[key],
        scheduleRequest: ({ url }: { url: string }) => {
            const path = url.replace("http://kavita/api", "");
            sent.push(path);
            const status = path.startsWith("/Download/") ? downloadStatus : 200;
            const payload = path.startsWith("/Series/chapter?")
                ? { pages: 2, files }
                : {
                      name: "Novel",
                      libraryId: 1,
                      format: files[0].format,
                      summary: "",
                      genres: [],
                      tags: [],
                      writers: [],
                      pencillers: [],
                  };
            return Promise.resolve([{ status }, JSON.stringify(payload)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const provider = () => new ChapterProvider(() => Promise.resolve("Bearer t"));
const open = () =>
    provider().getChapterDetails({
        chapterId: "9",
        sourceManga: { mangaId: "5" },
    } as never);

describe("books", () => {
    it("gives the EPUB file, with the authorization to download it", async () => {
        expect(await open()).toEqual({
            type: "file",
            format: "epub",
            id: "9",
            mangaId: "5",
            request: {
                url: "http://kavita/api/Download/chapter?chapterId=9",
                method: "GET",
                headers: { Authorization: "Bearer t" },
            },
        });
    });

    it("says which role is missing when Kavita refuses the download", async () => {
        downloadStatus = 403;
        await expect(open()).rejects.toThrow(/"Download" role/);
    });

    it("refuses a book in several files", async () => {
        files = [{ format: EPUB }, { format: EPUB }];
        await expect(open()).rejects.toThrow(/several files/);
    });

    it("still reads a PDF as images", async () => {
        files = [{ format: PDF }];
        const details = await open();
        expect("pages" in details && details.pages).toHaveLength(2);
        expect(sent.join()).not.toContain("/Download/");
    });

    it("opens the reader made for text, without looking for a webtoon", async () => {
        const type = async () =>
            (await new MangaProvider(provider()).getMangaDetails("5")).mangaInfo
                .contentType;
        expect(await type()).toBe("novel");
        expect(sent.join()).not.toContain("chapter-info");
        files = [{ format: PDF }];
        expect(await type()).toBe("comic");
    });
});
