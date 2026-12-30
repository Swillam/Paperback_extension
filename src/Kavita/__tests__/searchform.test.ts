import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchProvider } from "../providers/SearchProvider";
import { buildFilterPlan, type KavitaSearchMetadata } from "../utils/filters";

let sent: string[];

beforeEach(() => {
    sent = [];
    vi.stubGlobal("Application", {
        getState: (key: string) =>
            ({ kavita_url: "http://kavita", kavita_apikey: "key" })[key],
        scheduleRequest: (request: { url: string }) => {
            sent.push(request.url.replace("http://kavita/api", ""));
            let payload: unknown = [{ id: 25, title: "Slice of Life" }];
            if (request.url.includes("/Library/libraries")) {
                payload = [
                    { id: 1, name: "Manga", type: 0 },
                    { id: 2, name: "Books", type: 2 },
                    { id: 3, name: "Light novels", type: 4 },
                    { id: 4, name: "Comics", type: 5 },
                ];
            } else if (request.url.includes("/Metadata/people")) {
                payload = [
                    { id: 7, name: "Some One" },
                    { id: 8, name: "Some One" },
                    { id: 9, name: "Other" },
                ];
            }
            return Promise.resolve([{ status: 200 }, JSON.stringify(payload)]);
        },
        arrayBufferToUTF8String: (buffer: string) => buffer,
        // the selector is only an opaque id for the app: keep the method name
        Selector: (_object: unknown, method: string) => method,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

type Row = Record<string, unknown> & { id: string; title: string };
type Section = { id: string; items: Row[] };
type Handlers = Record<string, (value?: unknown) => Promise<void>>;

async function open(metadata?: KavitaSearchMetadata) {
    const form = await new SearchProvider().getAdvancedSearchForm({
        title: "",
        metadata,
    });
    vi.spyOn(form, "reloadForm").mockImplementation(() => undefined);
    const section = (id: string) =>
        (form.getSections() as unknown as Section[]).find((s) => s.id === id)
            ?.items ?? [];
    return {
        form,
        section,
        tap: (sectionId: string, title: string) => {
            const row = section(sectionId).find((r) => r.title === title);
            return (form as unknown as Handlers)[row?.["onSelect"] as string]();
        },
        choose: (rowId: string, value: Record<string, string>) =>
            (form as unknown as Handlers)[`__closure_selector-${rowId}`](value),
    };
}

describe("search form", () => {
    it("asks for the libraries once, and their tags", async () => {
        const { section } = await open();
        expect(sent).toEqual([
            "/Library/libraries",
            "/Metadata/genres?libraryIds=1,2,3,4",
            "/Metadata/people?libraryIds=1,2,3,4",
            "/Metadata/tags?libraryIds=1,2,3,4",
        ]);
        expect(section("library").map((r) => r.title)).toEqual([
            "Manga",
            "Books",
            "Light novels",
            "Comics",
        ]);

        const rows = section("tags");
        const items = (id: string) =>
            (
                rows.find((r) => r.id === id)?.["form"] as {
                    params: { items: unknown[] };
                }
            ).params.items;
        expect(items("tags-genres")).toEqual([
            { id: "genres-25:Slice_of_Life", title: "Slice of Life" },
        ]);
        // the same person is listed once
        expect(items("tags-people")).toEqual([
            { id: "people-7:Some_One", title: "Some One" },
            { id: "people-9:Other", title: "Other" },
        ]);
    });

    it("has Submit and Cancel, and searches everything by default", async () => {
        const { form } = await open();
        expect(form.requiresExplicitSubmission).toBe(true);
        expect(
            buildFilterPlan({
                title: "",
                metadata: form.getSearchQueryMetadata(),
            }).main,
        ).toBeUndefined();
    });

    it("turns the choices into Kavita filters", async () => {
        const { form, tap, choose } = await open();
        await tap("library", "Comics");
        await tap("status", "Completed");
        await tap("readState", "Unread");
        await tap("excludeOperator", "AND");
        await choose("tags-genres", { "genres-25:Slice_of_Life": "excluded" });
        const metadata = form.getSearchQueryMetadata();

        expect(metadata).toMatchObject({
            library: ["4"],
            status: ["2"],
            readState: ["unread"],
            includeOperator: ["AND"],
            excludeOperator: ["AND"],
        });
        expect(JSON.parse(JSON.stringify(metadata))).toStrictEqual(metadata);
        expect(
            buildFilterPlan({ title: "", metadata }).main?.statements,
        ).toHaveLength(4);
    });

    it("has a row for the person tapped on a title page", async () => {
        const { form, section, choose } = await open({ person: "Ann" });
        expect(section("staff")).toMatchObject([
            { id: "person", value: "Ann" },
        ]);
        await choose("person", "Bob" as never);
        expect(form.getSearchQueryMetadata().person).toBe("Bob");
    });

    it("can go back to any library, but keeps an operator", async () => {
        const { form, tap } = await open({ library: ["4"] });
        await tap("library", "Comics");
        await tap("includeOperator", "AND");
        expect(form.getSearchQueryMetadata()).toMatchObject({
            library: [],
            includeOperator: ["AND"],
        });
    });

    it("opens on the current choices and leaves them alone on Cancel", async () => {
        const saved: KavitaSearchMetadata = {
            library: ["4"],
            tags: { genres: { "genres-25:Slice_of_Life": "included" } },
        };
        const before = structuredClone(saved);
        const { form, tap, choose } = await open(saved);
        expect(form.getSearchQueryMetadata()).toMatchObject(before);
        await tap("library", "Manga");
        await choose("tags-genres", {});
        expect(saved).toEqual(before);
    });

    it("forgets a library that no longer exists", async () => {
        const { form, section } = await open({ library: ["99"] });
        expect(section("library")).toHaveLength(4);
        expect(form.getSearchQueryMetadata().library).toEqual([]);
    });
});
