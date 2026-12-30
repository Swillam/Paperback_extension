import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiscoverProvider } from "../providers/DiscoverProvider";
import { SearchProvider } from "../providers/SearchProvider";
import { parseFilters, type KavitaSearchMetadata } from "../utils/filters";

interface Statement {
    field: number;
    value: string;
}

// Which series the fake server finds by name, by genre and by status
let byName: number[];
let byGenre: number[];
let byStatus: number[];
let byPerson: number[];
// Ids of the people asked for
let askedPeople: string[];

const page = (ids: number[], url: string) => {
    const number = parseInt(/PageNumber=(\d+)/.exec(url)?.[1] ?? "1");
    const size = parseInt(/PageSize=(\d+)/.exec(url)?.[1] ?? "50");
    return ids
        .slice((number - 1) * size, number * size)
        .map((id) => ({ id, name: `S${id}` }));
};

beforeEach(() => {
    byName = [];
    byGenre = [];
    byStatus = [];
    byPerson = [];
    askedPeople = [];
    vi.stubGlobal("Application", {
        getState: (key: string) =>
            ({
                kavita_url: "http://kavita",
                kavita_apikey: "key",
                kavita_page_size: 10,
                kavita_use_age_ratings: false,
            })[key],
        scheduleRequest: (request: { url: string; body?: string }) => {
            let payload: unknown = {};
            if (request.url.includes("/Series/all-v2")) {
                const { statements } = JSON.parse(request.body ?? "{}") as {
                    statements: Statement[];
                };
                if (statements[0]?.field === 9) {
                    askedPeople = [...new Set(statements.map((s) => s.value))];
                }
                const lists: Record<number, number[]> = {
                    1: byName,
                    2: byStatus,
                    9: byPerson,
                    18: byGenre,
                };
                payload = page(lists[statements[0]?.field] ?? [], request.url);
            } else if (request.url.includes("/Metadata/genres")) {
                payload = [{ id: 25, title: "Slice of Life" }];
            } else if (request.url.includes("/Metadata/people")) {
                payload = [
                    { id: 1, name: "Ann" },
                    { id: 2, name: "Ann Other" },
                    { id: 9, name: "Ann" },
                ];
            } else if (request.url.includes("/Metadata/tags")) {
                payload = [{ id: 3, title: "School" }];
            }
            return Promise.resolve([{ status: 200 }, JSON.stringify(payload)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
const genre: KavitaSearchMetadata = {
    tags: { genres: { "genres-25:Slice_of_Life": "included" } },
};
const status: KavitaSearchMetadata = { status: ["2"] };

async function search(
    title: string,
    filters?: KavitaSearchMetadata,
): Promise<number[][]> {
    const pages: number[][] = [];
    let metadata: Kavita.Metadata | undefined;
    do {
        const result = await new SearchProvider().getSearchResults(
            { title, metadata: filters },
            metadata,
        );
        pages.push(result.items.map((item) => Number(item.mangaId)));
        metadata = result.metadata as Kavita.Metadata | undefined;
    } while (metadata && pages.length < 20);
    return pages;
}

describe("search with a title and filters", () => {
    it("finds nothing when no series has the title", async () => {
        byGenre = range(1, 5);
        expect(await search("zzz", genre)).toEqual([[]]);
    });

    it("finds nothing when no series satisfies the filter", async () => {
        byName = range(1, 5);
        expect(await search("S", status)).toEqual([[]]);
    });

    it("keeps the series that satisfy both, on full pages", async () => {
        byName = range(20, 45);
        byGenre = range(1, 40);
        const pages = await search("S", genre);
        expect(pages.map((ids) => ids.length)).toEqual([10, 10, 1]);
        expect(pages.flat()).toEqual(range(20, 40));
    });

    it("is not limited to 1000 series", async () => {
        byName = [2500];
        byGenre = range(1, 2600);
        expect(await search("S", genre)).toEqual([[2500]]);
    });

    it("does not announce an empty last page", async () => {
        byName = range(1, 10);
        expect(await search("S")).toEqual([range(1, 10)]);
    });
});

describe("genres and tags in Discover", () => {
    it("lists them, each opening a search the filters understand", async () => {
        const { items } = await new DiscoverProvider().getDiscoverSectionItems(
            { id: "tag_sections", title: "x", type: "genres" } as never,
            undefined,
        );
        const entries = items as unknown as {
            name: string;
            searchQuery: never;
        }[];
        expect(entries.map((item) => item.name)).toEqual([
            "Slice of Life",
            "School",
        ]);
        expect(
            entries.map((item) => parseFilters(item.searchQuery).include),
        ).toEqual([
            [{ comparison: 5, field: 18, value: "25" }],
            [{ comparison: 5, field: 6, value: "3" }],
        ]);
    });
});

describe("search for a person", () => {
    it("asks for every id of the name, whatever the case", async () => {
        byPerson = range(1, 12);
        const pages = await search("", { person: " ann " });
        expect(pages.flat()).toEqual(range(1, 12));
        expect(askedPeople).toEqual(["1", "9"]);
    });

    it("accepts a part of the name", async () => {
        byPerson = [4];
        expect(await search("", { person: "other" })).toEqual([[4]]);
        expect(askedPeople).toEqual(["2"]);
    });

    it("goes with the other choices and with a title", async () => {
        byPerson = [2, 3];
        byStatus = [1, 2];
        byName = [2, 3, 4];
        expect(await search("", { ...status, person: "Ann" })).toEqual([[2]]);
        expect(await search("S", { person: "Ann" })).toEqual([[2, 3]]);
    });

    it("finds nothing for someone unknown, instead of everything", async () => {
        byName = [1];
        expect(await search("", { person: "Nobody" })).toEqual([[]]);
        expect(await search("S", { person: "Nobody" })).toEqual([[]]);
    });
});
