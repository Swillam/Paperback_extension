import { afterEach, describe, expect, it, vi } from "vitest";
import { getKavitaApiKey, getKavitaUrl } from "../settings";
import { normalizeServerUrl } from "../utils/serverUrl";

describe("normalizeServerUrl", () => {
    it.each([
        ["", ""],
        [" https://kavita.example/ ", "https://kavita.example"],
        ["HTTP://kavita.example", "HTTP://kavita.example"],
        ["192.168.1.10:5000", "http://192.168.1.10:5000"],
        ["192.168.1.10", "http://192.168.1.10"],
        ["localhost:5000/", "http://localhost:5000"],
        ["nas", "http://nas"],
        ["nas.local/kavita", "http://nas.local/kavita"],
        ["[fd00::1]:5000", "http://[fd00::1]:5000"],
        ["kavita.example:5000", "http://kavita.example:5000"],
        ["kavita.example.com", "https://kavita.example.com"],
        ["example.com/kavita/", "https://example.com/kavita"],
    ])("%j becomes %j", (typed, url) => {
        expect(normalizeServerUrl(typed)).toBe(url);
    });
});

describe("server settings", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("are cleaned up before they are used", () => {
        const state: Record<string, unknown> = {
            kavita_url: "192.168.1.10:5000",
            kavita_apikey: " my-key\n",
        };
        vi.stubGlobal("Application", { getState: (k: string) => state[k] });
        expect(getKavitaUrl()).toBe("http://192.168.1.10:5000/api");
        expect(getKavitaApiKey()).toBe("my-key");
    });
});
