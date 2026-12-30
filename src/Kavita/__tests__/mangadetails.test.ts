import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChapterProvider } from "../providers/ChapterProvider";
import { MangaProvider } from "../providers/MangaProvider";
import { hasStripPages, hasWebtoonTag } from "../utils/webtoon";

const page = (width: number, height: number) => ({ width, height });

describe("webtoon signs", () => {
    it("knows the tags, and only whole ones", () => {
        const tag = (title: string) => hasWebtoonTag([{ title }]);
        expect(tag("Webtoon")).toBe(true);
        expect(tag("webtoons ")).toBe(true);
        expect(tag("Long Strip")).toBe(true);
        expect(tag("Not a webtoon")).toBe(false);
        expect(hasWebtoonTag([])).toBe(false);
    });

    it("knows the strips, even with a few short pages", () => {
        const strip = page(800, 4500);
        expect(hasStripPages([strip, strip, page(800, 200)])).toBe(true);
        expect(hasStripPages([strip])).toBe(true);
    });

    it("leaves the pages of a manga alone", () => {
        const manga = page(1419, 2200);
        expect(hasStripPages([manga, manga, page(800, 4500)])).toBe(false);
        expect(hasStripPages([page(2000, 1400)])).toBe(false);
        expect(hasStripPages([])).toBe(false);
        expect(hasStripPages([page(0, 0)])).toBe(false);
    });
});

describe("series page", () => {
    // Answer of the server by part of the address; a number is an HTTP error
    let answers: Record<string, unknown>;
    let sent: string[];

    beforeEach(() => {
        sent = [];
        answers = {
            "/Series/7": { id: 7, name: "Series", libraryId: 3 },
            "/Series/metadata": {
                summary: "",
                genres: [],
                tags: [],
                writers: [],
                pencillers: [],
                publicationStatus: 0,
                language: "en",
            },
            "/reading-profile/3/7": { readerMode: 0 },
            "/Series/volumes": [
                {
                    id: 1,
                    name: "1",
                    chapters: [
                        {
                            id: 70,
                            number: "1",
                            range: "1",
                            pages: 5,
                            pagesRead: 0,
                            isSpecial: false,
                            releaseDate: "2024-01-01T00:00:00",
                            created: "2024-01-01T00:00:00",
                        },
                    ],
                },
            ],
            "/Reader/chapter-info": { pageDimensions: [page(1000, 1500)] },
        };
        vi.stubGlobal("Application", {
            getState: (key: string) =>
                ({ kavita_url: "http://kavita", kavita_apikey: "key" })[key],
            scheduleRequest: ({ url }: { url: string }) => {
                const path = url.replace("http://kavita/api", "");
                sent.push(path);
                const key = Object.keys(answers).find((k) =>
                    path.startsWith(k),
                );
                const answer = key === undefined ? 404 : answers[key];
                return Promise.resolve(
                    typeof answer === "number"
                        ? [{ status: answer }, ""]
                        : [{ status: 200 }, JSON.stringify(answer)],
                );
            },
            arrayBufferToUTF8String: (buffer: string) => buffer,
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const details = async () =>
        (
            await new MangaProvider(
                new ChapterProvider(() => Promise.resolve("Bearer t")),
            ).getMangaDetails("7")
        ).mangaInfo;

    // Paperback refuses the chapters that do not carry the very object it sent
    it("gives chapters attached to the series sent by the app", async () => {
        const chapters = new ChapterProvider(() => Promise.resolve("Bearer t"));
        const opened = await new MangaProvider(chapters).getMangaDetails("7");

        for (let i = 0; i < 2; i++) {
            const fromApp = structuredClone(opened);
            const [chapter] = await chapters.getChapters(fromApp);
            expect(chapter.sourceManga).toBe(fromApp);
        }
        // and the server was still asked only once
        expect(
            sent.filter((path) => path.startsWith("/Series/volumes")),
        ).toHaveLength(1);
    });

    describe("webtoon", () => {
        it("is not one with normal pages", async () => {
            expect((await details()).isWebtoon).toBe(false);
            expect(sent).toContain(
                "/Reader/chapter-info?chapterId=70&includeDimensions=true",
            );
        });

        it("is one with long strips", async () => {
            answers["/Reader/chapter-info"] = {
                pageDimensions: [page(800, 5000)],
            };
            expect((await details()).isWebtoon).toBe(true);
        });

        it("is one when Kavita reads it as one", async () => {
            answers["/reading-profile/3/7"] = { readerMode: 2 };
            expect((await details()).isWebtoon).toBe(true);
        });

        it("trusts the tag without asking anything more", async () => {
            answers["/Series/metadata"] = {
                ...(answers["/Series/metadata"] as object),
                tags: [{ id: 1, title: "Webtoon" }],
            };
            expect((await details()).isWebtoon).toBe(true);
            expect(sent.join()).not.toMatch(/reading-profile|chapter-info/);
        });

        it("still shows the series when the checks fail", async () => {
            answers["/reading-profile/3/7"] = 404;
            answers["/Reader/chapter-info"] = 500;
            const info = await details();
            expect(info.primaryTitle).toBe("Series");
            expect(info.isWebtoon).toBe(false);
        });
    });

    describe("extra sections", () => {
        const person = (id: number, name: string) => ({ id, name });

        it("has none without staff or related series", async () => {
            expect((await details()).extras).toEqual([]);
        });

        it("lists each person once, with every role", async () => {
            answers["/Series/metadata"] = {
                ...(answers["/Series/metadata"] as object),
                writers: [person(1, "Ann"), person(2, "Bob")],
                // the same person, under another id
                coverArtists: [person(9, "Ann")],
            };
            const [staff, ...others] = (await details()).extras ?? [];
            expect(others).toEqual([]);
            expect(staff).toMatchObject({
                type: "staff",
                id: "person",
                items: [
                    {
                        id: "Ann",
                        staff: {
                            title: "Ann",
                            subtitle: "Writer, Cover Artist",
                            imageUrl:
                                "http://kavita/api/image/person-cover?personId=1&apiKey=key&ext=.png",
                        },
                    },
                    { id: "Bob", staff: { subtitle: "Writer" } },
                ],
            });
        });

        it("lists each related series once", async () => {
            answers["/Series/all-related"] = {
                sourceSeriesId: 7,
                sequels: [person(8, "Next")],
                others: [person(8, "Next"), person(5, "Else")],
                spinOffs: null,
            };
            expect((await details()).extras).toMatchObject([
                {
                    type: "relation",
                    items: [
                        { id: "8", title: "Next", subtitle: "Sequel" },
                        { id: "5", title: "Else", subtitle: "Other" },
                    ],
                },
            ]);
        });
    });
});
