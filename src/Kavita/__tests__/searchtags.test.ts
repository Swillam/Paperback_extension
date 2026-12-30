import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchProvider } from "../providers/SearchProvider";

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
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("search filters", () => {
    it("ask for the libraries once, and the tags of the readable ones", async () => {
        const filters = await new SearchProvider().getSearchFilters();
        expect(sent).toEqual([
            "/Library/libraries",
            "/Metadata/genres?libraryIds=1,4",
            "/Metadata/people?libraryIds=1,4",
            "/Metadata/tags?libraryIds=1,4",
        ]);

        const options = (id: string) =>
            (
                filters.find((f) => f.id === id) as {
                    options: { id: string; value: string }[];
                }
            ).options;
        expect(options("library").map((o) => o.value)).toEqual([
            "Any",
            "Manga",
            "Comics",
        ]);
        expect(options("tags-genres")).toEqual([
            { id: "genres-25:Slice_of_Life", value: "Slice of Life" },
        ]);
        // the same person is listed once
        expect(options("tags-people")).toEqual([
            { id: "people-7:Some_One", value: "Some One" },
            { id: "people-9:Other", value: "Other" },
        ]);
    });
});
