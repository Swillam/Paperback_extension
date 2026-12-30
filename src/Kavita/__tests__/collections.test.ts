import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CollectionProvider } from "../providers/CollectionProvider";
import {
    collectionManagedId,
    parseCollectionRef,
    WANT_TO_READ_ID,
} from "../utils/collections";

describe("collection ids", () => {
    it("round-trips Kavita collection ids", () => {
        expect(parseCollectionRef(collectionManagedId(5))).toEqual({
            kind: "collection",
            id: 5,
        });
    });

    it("recognises Want to Read", () => {
        expect(parseCollectionRef(WANT_TO_READ_ID)).toEqual({
            kind: "want-to-read",
        });
    });

    it("rejects unknown ids", () => {
        for (const id of ["", "collection-", "collection-x", "reading", "5"]) {
            expect(parseCollectionRef(id)).toBeUndefined();
        }
    });
});

interface SentRequest {
    url: string;
    method?: string;
    body?: string;
}

let sent: SentRequest[];
let answers: Record<string, unknown>;
// Address refused by the server
let failing: string | undefined;

beforeEach(() => {
    sent = [];
    answers = {};
    failing = undefined;
    vi.stubGlobal("Application", {
        getState: (key: string) =>
            ({
                kavita_url: "http://kavita",
                kavita_apikey: "key",
                kavita_use_age_ratings: false,
            })[key],
        scheduleRequest: (request: SentRequest) => {
            sent.push(request);
            const key = Object.keys(answers).find((k) =>
                request.url.includes(k),
            );
            const payload = JSON.stringify(key ? answers[key] : []);
            const status =
                failing !== undefined && request.url.includes(failing)
                    ? 500
                    : 200;
            return Promise.resolve([{ status }, payload]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const manga = (id: number) => ({ mangaId: `${id}` }) as never;

describe("CollectionProvider", () => {
    it("lists Want to Read first, then the user's collections", async () => {
        answers["/Collection?"] = [
            { id: 3, title: "Favourites" },
            { id: 9, title: "To buy" },
        ];
        const collections =
            await new CollectionProvider().getManagedCollections();
        expect(collections).toEqual([
            { id: "want-to-read", title: "Want to Read" },
            { id: "collection-3", title: "Favourites" },
            { id: "collection-9", title: "To buy" },
        ]);
    });

    it("reads the series of a collection", async () => {
        answers["series-by-collection"] = [
            { id: 16, name: "A", libraryId: 2 },
            { id: 20, name: "B", libraryId: 2 },
        ];
        const mangas = (
            await new CollectionProvider().getManagedCollectionItems([
                {
                    id: "collection-1",
                    title: "Test",
                },
            ])
        )[0].items;
        expect(mangas.map((m) => m.mangaId)).toEqual(["16", "20"]);
        expect(sent[0]?.url).toContain("collectionId=1");
        expect(sent[0]?.method).toBe("GET");
    });

    const favourites = { id: "collection-4", title: "Favourites" };
    const wantToRead = { id: "want-to-read", title: "Want to Read" };
    const apply = (changes: unknown[]) =>
        new CollectionProvider().applyManagedCollectionChanges(
            changes as never,
        );
    const paths = () =>
        sent.map(({ url }) => url.replace("http://kavita/api", ""));

    it("reads several collections, each with its own series", async () => {
        answers["collectionId=4"] = [{ id: 16, name: "A", libraryId: 2 }];
        answers["/want-to-read/v2"] = [{ id: 20, name: "B", libraryId: 2 }];
        const result = await new CollectionProvider().getManagedCollectionItems(
            [favourites, wantToRead],
        );
        expect(
            result.map((c) => [c.collectionId, c.items.map((m) => m.mangaId)]),
        ).toEqual([
            ["collection-4", ["16"]],
            ["want-to-read", ["20"]],
        ]);
    });

    it("adds series to a collection with its id and title, in one request", async () => {
        const failures = await apply([
            { id: "a", type: "add", to: favourites, sourceManga: manga(16) },
            { id: "b", type: "add", to: favourites, sourceManga: manga(47) },
        ]);
        expect(failures).toEqual([]);
        expect(paths()).toEqual(["/Collection/update-for-series"]);
        expect(JSON.parse(sent[0]?.body ?? "{}")).toEqual({
            collectionTagId: 4,
            collectionTagTitle: "Favourites",
            seriesIds: [16, 47],
        });
    });

    it("removes series by sending back the whole collection", async () => {
        answers["/Collection/single"] = {
            id: 4,
            title: "Favourites",
            itemCount: 3,
        };
        await apply([
            {
                id: "a",
                type: "remove",
                from: favourites,
                sourceManga: manga(20),
            },
        ]);
        expect(paths()).toEqual([
            "/Collection/single?collectionId=4",
            "/Collection/update-series",
        ]);
        expect(JSON.parse(sent[1]?.body ?? "{}")).toEqual({
            tag: { id: 4, title: "Favourites", itemCount: 3 },
            seriesIdsToRemove: [20],
        });
    });

    const move = {
        id: "m",
        type: "move",
        from: wantToRead,
        to: favourites,
        sourceManga: manga(16),
    };

    it("moves a series by adding it first, then removing it", async () => {
        expect(await apply([move])).toEqual([]);
        expect(paths()).toEqual([
            "/Collection/update-for-series",
            "/want-to-read/remove-series",
        ]);
    });

    it("does not remove a moved series that could not be added", async () => {
        failing = "/Collection/update-for-series";
        const failures = await apply([
            move,
            { id: "w", type: "add", to: wantToRead, sourceManga: manga(5) },
        ]);
        // only the move failed, the other change was still applied
        expect(failures.map((f) => f.changeId)).toEqual(["m"]);
        expect(failures[0].reason).toContain("HTTP 500");
        expect(paths()).toEqual([
            "/Collection/update-for-series",
            "/want-to-read/add-series",
        ]);
    });

    it("reports what is not a Kavita series or collection", async () => {
        const failures = await apply([
            {
                id: "a",
                type: "add",
                to: favourites,
                sourceManga: { mangaId: "x" },
            },
            {
                id: "b",
                type: "add",
                to: { id: "nope", title: "?" },
                sourceManga: manga(1),
            },
        ]);
        expect(failures.map((f) => f.changeId).sort()).toEqual(["a", "b"]);
        expect(sent).toEqual([]);
    });

    it("sends nothing when there is nothing to change", async () => {
        expect(await apply([])).toEqual([]);
        expect(sent).toEqual([]);
    });

    it("rejects an unknown collection", async () => {
        await expect(
            new CollectionProvider().getManagedCollectionItems([
                {
                    id: "nope",
                    title: "?",
                },
            ]),
        ).rejects.toThrow("Unknown Kavita collection");
    });
});
