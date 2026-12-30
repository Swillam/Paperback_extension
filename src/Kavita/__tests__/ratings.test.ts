import { ContentRating } from "@paperback/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChapterProvider } from "../providers/ChapterProvider";
import { CollectionProvider } from "../providers/CollectionProvider";
import { DiscoverProvider } from "../providers/DiscoverProvider";
import { MangaProvider } from "../providers/MangaProvider";
import { RatingProvider } from "../providers/RatingProvider";
import { SearchProvider } from "../providers/SearchProvider";
import { contentRatingFor } from "../utils/rating";

// Series id -> Kavita age rating: unknown, teen, mature 17+, adults only
const AGE_RATINGS: Record<number, number> = { 1: 0, 2: 8, 3: 10, 4: 13 };
const EXPECTED = [
    ContentRating.EVERYONE,
    ContentRating.EVERYONE,
    ContentRating.MATURE,
    ContentRating.ADULT,
];

let state: Record<string, unknown>;
let ratingRequests: number;
let ratingStatus: number;

beforeEach(() => {
    state = { kavita_url: "http://kavita", kavita_apikey: "key" };
    ratingRequests = 0;
    ratingStatus = 200;
    vi.stubGlobal("Application", {
        getState: (key: string) => state[key],
        scheduleRequest: (request: { url: string; body?: string }) => {
            const list = Object.keys(AGE_RATINGS).map((id) => ({
                id: Number(id),
                seriesId: Number(id),
                name: `S${id}`,
                seriesName: `S${id}`,
                created: "2024-01-01T00:00:00",
                libraryId: 1,
            }));
            let payload: unknown = list;
            const minimum = /"comparison":2,"field":4,"value":"(\d+)"/.exec(
                request.body ?? "",
            )?.[1];
            if (minimum !== undefined) {
                ratingRequests++;
                if (ratingStatus !== 200) {
                    return Promise.resolve([{ status: ratingStatus }, ""]);
                }
                payload = list.filter(
                    ({ id }) => AGE_RATINGS[id] >= Number(minimum),
                );
            } else if (request.url.includes("/Series/metadata")) {
                payload = {
                    summary: "",
                    genres: [],
                    tags: [],
                    writers: [],
                    pencillers: [],
                    publicationStatus: 0,
                    ageRating: 13,
                };
            } else if (request.url.endsWith("/Series/4")) {
                payload = list[3];
            }
            return Promise.resolve([{ status: 200 }, JSON.stringify(payload)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const ratings = (items: unknown[]) =>
    items.map((i) => (i as { contentRating: ContentRating }).contentRating);
const section = (id: string) => ({ id, title: "x", type: "x" }) as never;

describe("contentRatingFor", () => {
    it("maps Kavita's age ratings", () => {
        const of = (from: number, to: number) =>
            new Set(
                Array.from({ length: to - from + 1 }, (_, i) =>
                    contentRatingFor(from + i),
                ),
            );
        expect([...of(-1, 8)]).toEqual([ContentRating.EVERYONE]);
        expect([...of(9, 11)]).toEqual([ContentRating.MATURE]);
        expect([...of(12, 14)]).toEqual([ContentRating.ADULT]);
        expect(contentRatingFor(undefined)).toBe(ContentRating.EVERYONE);
    });
});

describe("age ratings in the lists", () => {
    it.each(["ondeck", "latest_updates", "recently_added", "1"])(
        "rates the series of the section %s",
        async (id) => {
            const result = await new DiscoverProvider().getDiscoverSectionItems(
                section(id),
                undefined,
            );
            expect(ratings(result.items)).toEqual(EXPECTED);
        },
    );

    it("rates the search results", async () => {
        const result = await new SearchProvider().getSearchResults(
            { title: "" },
            undefined,
        );
        expect(ratings(result.items)).toEqual(EXPECTED);
    });

    it("rates the library collections", async () => {
        const mangas = (
            await new CollectionProvider().getManagedCollectionItems([
                {
                    id: "want-to-read",
                    title: "x",
                },
            ])
        )[0].items;
        expect(ratings(mangas.map((m) => m.mangaInfo))).toEqual(EXPECTED);
    });

    it("rates the series page", async () => {
        const manga = await new MangaProvider(
            new ChapterProvider(() => Promise.resolve("Bearer t")),
        ).getMangaDetails("4");
        expect(manga.mangaInfo.contentRating).toBe(ContentRating.ADULT);
    });

    it("asks once for the sections loading together", async () => {
        const provider = new DiscoverProvider(new RatingProvider());
        await Promise.all(
            ["ondeck", "recently_added", "1"].map((id) =>
                provider.getDiscoverSectionItems(section(id), undefined),
            ),
        );
        // the mature series and the adult ones
        expect(ratingRequests).toBe(2);
    });

    it("still shows the lists when the ratings fail, then tries again", async () => {
        ratingStatus = 500;
        const provider = new DiscoverProvider();
        const failed = await provider.getDiscoverSectionItems(
            section("1"),
            undefined,
        );
        expect(failed.items).toHaveLength(4);

        ratingStatus = 200;
        const result = await provider.getDiscoverSectionItems(
            section("1"),
            undefined,
        );
        expect(ratings(result.items)).toEqual(EXPECTED);
    });

    it("can be turned off", async () => {
        state["kavita_use_age_ratings"] = false;
        const result = await new DiscoverProvider().getDiscoverSectionItems(
            section("1"),
            undefined,
        );
        expect(new Set(ratings(result.items))).toEqual(
            new Set([ContentRating.EVERYONE]),
        );
        const manga = await new MangaProvider(
            new ChapterProvider(() => Promise.resolve("Bearer t")),
        ).getMangaDetails("4");
        expect(manga.mangaInfo.contentRating).toBe(ContentRating.EVERYONE);
        expect(ratingRequests).toBe(0);
    });
});
