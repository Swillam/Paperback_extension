import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MangaProgressForm } from "../forms/MangaProgressForm";
import { ChapterProvider } from "../providers/ChapterProvider";
import { ProgressProvider } from "../providers/ProgressProvider";
import { readingStatusOf } from "../utils/chapters";

interface SentRequest {
    url: string;
    method: string;
    body?: unknown;
}

let sent: SentRequest[];
let volumes: unknown[];
let chapterStatus: number;
let chapterPages: number;

const chapter = (id: number, pages: number, pagesRead: number, extra = {}) => ({
    id,
    number: `${id}`,
    range: `${id}`,
    pages,
    pagesRead,
    isSpecial: false,
    releaseDate: "2024-01-01T00:00:00",
    created: "2024-01-01T00:00:00",
    ...extra,
});

beforeEach(() => {
    sent = [];
    volumes = [];
    chapterStatus = 200;
    chapterPages = 30;
    vi.stubGlobal("Application", {
        getState: (key: string) =>
            ({ kavita_url: "http://kavita", kavita_apikey: "key" })[key],
        Selector: (_object: unknown, method: string) => method,
        scheduleRequest: (request: SentRequest) => {
            sent.push(request);
            if (request.url.includes("/Series/chapter?")) {
                return Promise.resolve([
                    { status: chapterStatus },
                    JSON.stringify({ pages: chapterPages, volumeId: 77 }),
                ]);
            }
            return Promise.resolve([{ status: 200 }, JSON.stringify(volumes)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const manga = { mangaId: "5", mangaInfo: {} } as never;
const writes = () => sent.filter((r) => r.method === "POST");

async function openForm(): Promise<MangaProgressForm> {
    const provider = new ProgressProvider(new ChapterProvider());
    return (await provider.getMangaProgressManagementForm(
        manga,
    )) as MangaProgressForm;
}

describe("readingStatusOf", () => {
    it("is unread, reading or read", () => {
        const c = (pages: number, pagesRead: number) => ({ pages, pagesRead });
        expect(readingStatusOf([])).toBe("unread");
        expect(readingStatusOf([c(10, 0), c(10, 0)])).toBe("unread");
        expect(readingStatusOf([c(10, 3), c(10, 0)])).toBe("reading");
        expect(readingStatusOf([c(10, 10), c(10, 0)])).toBe("reading");
        expect(readingStatusOf([c(10, 10), c(10, 10)])).toBe("read");
    });
});

describe("progress form", () => {
    it("has the buttons Paperback needs to send the changes", async () => {
        expect((await openForm()).requiresExplicitSubmission).toBe(true);
    });

    it.each([
        ["a chapter started but not finished", 50],
        ["nothing read", 0],
        ["everything read", 200],
    ])("submitted unchanged with %s, sends nothing", async (_, pagesRead) => {
        volumes = [
            { id: 1, name: "1", chapters: [chapter(9, 200, pagesRead)] },
        ];
        await (await openForm()).formDidSubmit();
        expect(writes()).toEqual([]);
    });

    it.each([
        ["read", "mark-read"],
        ["unread", "mark-unread"],
    ])("sends the status %s", async (status, action) => {
        volumes = [{ id: 1, name: "1", chapters: [chapter(9, 200, 50)] }];
        const form = await openForm();
        vi.spyOn(form, "reloadForm").mockImplementation(() => undefined);
        await form.handleStatusChange([status]);
        await form.formDidSubmit();
        expect(writes().map((r) => r.url)).toEqual([
            `http://kavita/api/Reader/${action}`,
        ]);
    });
});

describe("chapter read actions", () => {
    const run = (additionalInfo?: Record<string, string>) =>
        new ProgressProvider(
            new ChapterProvider(),
        ).processChapterReadActionQueue([
            {
                id: "action",
                sourceManga: manga,
                readChapter: { chapterId: "9", additionalInfo },
            },
        ] as never);

    it("uses the pages and the volume saved with the chapter", async () => {
        const result = await run({ pages: "12", volumeId: "3" });
        expect(result.successfulItems).toEqual(["action"]);
        expect(sent).toHaveLength(1);
        expect(sent[0].body).toMatchObject({ pageNum: 12, volumeId: 3 });
    });

    it("asks Kavita when they are missing, instead of sending page 0", async () => {
        const result = await run();
        expect(result.successfulItems).toEqual(["action"]);
        expect(writes()[0].body).toMatchObject({ pageNum: 30, volumeId: 77 });
    });

    it("writes nothing when the pages stay unknown", async () => {
        chapterStatus = 404;
        expect((await run()).failedItems).toEqual(["action"]);
        chapterStatus = 200;
        chapterPages = 0;
        expect((await run()).failedItems).toEqual(["action"]);
        expect(writes()).toEqual([]);
    });
});

describe("last read chapter", () => {
    const special = { isSpecial: true, number: "-100000" };
    const lastRead = async () =>
        (
            await new ProgressProvider(new ChapterProvider()).getMangaProgress(
                manga,
            )
        )?.lastReadChapter.chapterId;
    const volume = (...chapters: unknown[]) => [{ id: 1, name: "1", chapters }];

    it("is none for a series never opened or a first chapter not finished", async () => {
        volumes = volume(chapter(1, 9, 0), chapter(2, 9, 0));
        expect(await lastRead()).toBeUndefined();
        volumes = volume(chapter(1, 9, 5), chapter(2, 9, 0));
        expect(await lastRead()).toBeUndefined();
    });

    it("is the last one read to the end, not the next one to read", async () => {
        volumes = volume(
            chapter(1, 9, 9),
            chapter(2, 9, 9),
            chapter(3, 9, 4),
            chapter(4, 9, 0),
        );
        expect(await lastRead()).toBe("2");
    });

    it("ignores the specials, unless the series only has specials", async () => {
        volumes = volume(
            chapter(1, 9, 9),
            chapter(2, 9, 0),
            chapter(3, 9, 9, special),
        );
        expect(await lastRead()).toBe("1");
        volumes = volume(chapter(3, 9, 9, special), chapter(4, 9, 0, special));
        expect(await lastRead()).toBe("3");
    });
});

describe("specials", () => {
    it("get a number each, next to the regular chapters", async () => {
        const special = { isSpecial: true, number: "-100000" };
        volumes = [
            {
                id: 1,
                name: "2",
                chapters: [chapter(1, 9, 0, { number: "-100000" })],
            },
            { id: 2, name: "-100000", chapters: [chapter(4, 9, 0)] },
            {
                id: 3,
                name: "100000",
                chapters: [
                    chapter(5, 9, 0, special),
                    chapter(6, 9, 0, special),
                ],
            },
        ];
        const chapters = await new ChapterProvider().getChapters(manga);
        expect(chapters.map((c) => [c.volume, c.chapNum])).toEqual([
            [2, 1],
            [0, 4],
            [0, 1],
            [0, 2],
        ]);
    });
});
