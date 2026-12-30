import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchSettingsForm } from "../forms/SearchSettingsForm";
import { DiscoverProvider } from "../providers/DiscoverProvider";
import { IconProvider } from "../providers/IconProvider";
import { RatingProvider } from "../providers/RatingProvider";
import { SearchProvider } from "../providers/SearchProvider";

// Series id -> Kavita publication status and age rating
const SERIES: Record<number, { status: number; age: number }> = {
    1: { status: 0, age: 0 }, // ongoing, unknown rating
    2: { status: 1, age: 1 }, // hiatus, rating pending
    3: { status: 2, age: 3 }, // completed, everyone
    4: { status: 3, age: 8 }, // cancelled, teen
    5: { status: 4, age: 10 }, // ended, mature 17+
    6: { status: 0, age: 13 }, // ongoing, adults only
};
const STATUS = ["▶️", "⏸️", "✅", "❌", "📕", "▶️"];
const RATING = ["", "", "🟢", "🟡", "🟠", "🔞"];
const BOTH = STATUS.map((icon, i) => RATING[i] + icon);

let state: Record<string, unknown>;
let iconRequests: number;
let iconStatus: number;

beforeEach(() => {
    state = {
        kavita_url: "http://kavita",
        kavita_apikey: "key",
        // so the only filtered requests are the ones of the icons
        kavita_use_age_ratings: false,
    };
    iconRequests = 0;
    iconStatus = 200;
    vi.stubGlobal("Application", {
        getState: (key: string) => state[key],
        Selector: (_object: unknown, method: string) => method,
        scheduleRequest: (request: { url: string; body?: string }) => {
            let list = Object.keys(SERIES).map((id) => ({
                id: Number(id),
                seriesId: Number(id),
                name: `S${id}`,
                seriesName: `S${id}`,
                title: `Chapter ${id}`,
                created: "2024-01-01T00:00:00",
                libraryId: 1,
            }));
            const [, comparison, field, value] =
                /"comparison":(\d),"field":(2|4),"value":"(\d+)"/.exec(
                    request.body ?? "",
                ) ?? [];
            if (field) {
                iconRequests++;
                if (iconStatus !== 200) {
                    return Promise.resolve([{ status: iconStatus }, ""]);
                }
                expect(comparison).toBe(field === "2" ? "0" : "2");
                list = list.filter(({ id }) =>
                    field === "2"
                        ? SERIES[id].status === Number(value)
                        : SERIES[id].age >= Number(value),
                );
            }
            return Promise.resolve([{ status: 200 }, JSON.stringify(list)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const section = (id: string) => ({ id, title: "x", type: "x" }) as never;
const lines = (items: unknown[]) =>
    items.map((item) => {
        const { subtitle, supertitle } = item as Record<string, unknown>;
        return subtitle ?? supertitle;
    });
const show = (kind: "status" | "rating") => {
    state[`kavita_show_${kind}_icons`] = true;
};

describe("status and rating icons", () => {
    it.each(["ondeck", "recently_added", "1"])(
        "are shown in the section %s",
        async (id) => {
            show("status");
            show("rating");
            const { items } =
                await new DiscoverProvider().getDiscoverSectionItems(
                    section(id),
                    undefined,
                );
            expect(lines(items)).toEqual(BOTH);
        },
    );

    it("come before the chapter in the latest updates", async () => {
        show("status");
        show("rating");
        const { items } = await new DiscoverProvider().getDiscoverSectionItems(
            section("latest_updates"),
            undefined,
        );
        expect(lines(items)).toEqual(
            BOTH.map((icons, i) => `${icons} Chapter ${i + 1}`),
        );
    });

    it("are shown in the search results", async () => {
        show("status");
        show("rating");
        const { items } = await new SearchProvider().getSearchResults(
            { title: "" },
            undefined,
        );
        expect(lines(items)).toEqual(BOTH);
    });

    it("can be turned on separately", async () => {
        const search = async () =>
            lines(
                (
                    await new SearchProvider().getSearchResults(
                        { title: "" },
                        undefined,
                    )
                ).items,
            );
        show("status");
        expect(await search()).toEqual(STATUS);
        state = { ...state, kavita_show_status_icons: false };
        show("rating");
        expect(await search()).toEqual(RATING.map((icon) => icon || undefined));
    });

    it("are off by default, without any request", async () => {
        const provider = new DiscoverProvider();
        const list = await provider.getDiscoverSectionItems(
            section("1"),
            undefined,
        );
        expect(new Set(lines(list.items))).toEqual(new Set([undefined]));
        const updates = await provider.getDiscoverSectionItems(
            section("latest_updates"),
            undefined,
        );
        expect(lines(updates.items)[0]).toBe("Chapter 1");
        expect(iconRequests).toBe(0);
    });

    it("are asked once for Discover and search", async () => {
        show("status");
        show("rating");
        const shared = new IconProvider();
        const discover = new DiscoverProvider(new RatingProvider(), shared);
        await Promise.all([
            ...["ondeck", "recently_added", "1"].map((id) =>
                discover.getDiscoverSectionItems(section(id), undefined),
            ),
            new SearchProvider(new RatingProvider(), shared).getSearchResults(
                { title: "" },
                undefined,
            ),
        ]);
        // five statuses and four ratings
        expect(iconRequests).toBe(9);
    });

    it("do not prevent the lists when they fail, and are asked again", async () => {
        show("status");
        iconStatus = 500;
        const provider = new DiscoverProvider();
        const load = async () =>
            lines(
                (
                    await provider.getDiscoverSectionItems(
                        section("1"),
                        undefined,
                    )
                ).items,
            );
        expect(await load()).toEqual(STATUS.map(() => undefined));
        iconStatus = 200;
        expect(await load()).toEqual(STATUS);
    });

    it("are explained in the settings", () => {
        const rows = new SearchSettingsForm()
            .getSections()
            .flatMap((s) => (s as unknown as { items: unknown[] }).items)
            .map((r) => r as Record<string, unknown>);
        const row = (id: string) => rows.find((r) => r["id"] === id);
        expect(row("showStatusIcons")).toMatchObject({
            value: false,
            subtitle:
                "▶️ Ongoing, ✅ Completed, ⏸️ Hiatus, ❌ Cancelled, 📕 Ended",
        });
        expect(row("showRatingIcons")).toMatchObject({
            value: false,
            subtitle: "🟢 Everyone, 🟡 Teen, 🟠 Mature, 🔞 Adult",
        });
    });
});
