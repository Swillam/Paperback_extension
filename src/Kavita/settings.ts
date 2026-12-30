import { normalizeOrder } from "./utils/discoverOrder";
import { FALLBACK_LANGUAGE, LANGUAGE_OPTIONS } from "./utils/language";
import { parsePageSize } from "./utils/numbers";
import { normalizeServerUrl } from "./utils/serverUrl";

export function getKavitaUrl(): string {
    const rawUrl = Application.getState("kavita_url");

    if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
        return "";
    }

    const url = normalizeServerUrl(rawUrl);

    return url.endsWith("/api") ? url : `${url}/api`;
}

/**
 * The server URL as typed by the user (getKavitaUrl adds the /api suffix)
 */
export function getKavitaUrlSetting(): string {
    const rawUrl = Application.getState("kavita_url");
    return typeof rawUrl === "string" ? rawUrl : "";
}

export function setKavitaUrl(url: string): void {
    Application.setState(url, "kavita_url");
}

export function getKavitaApiKey(): string {
    const apiKey = Application.getState("kavita_apikey");
    // A pasted key often comes with a space or a line break
    return typeof apiKey === "string" ? apiKey.trim() : "";
}

export function setKavitaApiKey(apiKey: string): void {
    Application.setState(apiKey, "kavita_apikey");
}

export function getKavitaPageSize(): string {
    return String(getKavitaPageSizeNumber());
}

export function getKavitaPageSizeNumber(): number {
    return parsePageSize(Application.getState("kavita_page_size"));
}

export function setKavitaPageSize(pageSize: string): void {
    Application.setState(pageSize, "kavita_page_size");
}

export function getKavitaEnableRecursiveSearch(): boolean {
    const enableRecursiveSearch = Application.getState(
        "kavita_enable_recursive_search",
    ) as boolean | undefined;
    if (enableRecursiveSearch === undefined) {
        return false;
    }
    return enableRecursiveSearch;
}

export function setKavitaEnableRecursiveSearch(
    enableRecursiveSearch: boolean,
): void {
    Application.setState(
        enableRecursiveSearch,
        "kavita_enable_recursive_search",
    );
}

export const DISCOVER_SECTION_TOGGLES = [
    { id: "ondeck", title: "On Deck" },
    { id: "latest_updates", title: "Latest Updates" },
    { id: "recently_added", title: "Recently Added" },
    { id: "tag_sections", title: "Genres & Tags" },
    { id: "libraries", title: "Library Sections" },
    { id: "smart_filters", title: "Smart Filters" },
] as const;

export function getDiscoverSectionStateKey(id: string): string {
    return `kavita_show_${id}`;
}

/**
 * Whether a discover section is shown (all of them are by default)
 */
export function isDiscoverSectionEnabled(id: string): boolean {
    const value = Application.getState(getDiscoverSectionStateKey(id));
    return typeof value === "boolean" ? value : true;
}

// Keys of the discover section order and of the update settings
export const DISCOVER_ORDER_KEY = "kavita_discover_order";
export const OPTIMIZE_UPDATES_KEY = "kavita_optimize_updates";
export const SKIP_UNREAD_KEY = "kavita_skip_unread";
export const SKIP_NEW_KEY = "kavita_skip_new";
export const SKIP_STATUS_KEY = "kavita_skip_status";
export const USE_AGE_RATINGS_KEY = "kavita_use_age_ratings";
export const DEFAULT_LANGUAGE_KEY = "kavita_default_language";
export const SHOW_STATUS_ICONS_KEY = "kavita_show_status_icons";
export const SHOW_RATING_ICONS_KEY = "kavita_show_rating_icons";

/**
 * Whether the icon of the publication status is shown in the lists (off by default)
 */
export function getShowStatusIcons(): boolean {
    return Application.getState(SHOW_STATUS_ICONS_KEY) === true;
}

/**
 * Whether the icon of the age rating is shown in the lists (off by default)
 */
export function getShowRatingIcons(): boolean {
    return Application.getState(SHOW_RATING_ICONS_KEY) === true;
}

/**
 * Language of the chapters when neither they nor their series have one in Kavita
 */
export function getDefaultLanguage(): string {
    const value: unknown = Application.getState(DEFAULT_LANGUAGE_KEY);
    const id: unknown = Array.isArray(value) ? value[0] : value;
    return (
        LANGUAGE_OPTIONS.find((option) => option.id === id)?.id ??
        FALLBACK_LANGUAGE
    );
}

/**
 * Whether the age rating of the series is given to Paperback (on by default)
 */
export function getUseAgeRatings(): boolean {
    const value = Application.getState(USE_AGE_RATINGS_KEY);
    return typeof value === "boolean" ? value : true;
}

/**
 * Order of the discover section groups chosen by the user
 */
export function getDiscoverOrder(): string[] {
    return normalizeOrder(Application.getState(DISCOVER_ORDER_KEY));
}

/**
 * Whether the update check only fetches the series that changed (on by default)
 */
export function getOptimizeUpdates(): boolean {
    const value = Application.getState(OPTIMIZE_UPDATES_KEY);
    return typeof value === "boolean" ? value : true;
}

function readThreshold(key: string, fallback: number): number {
    const value: unknown = Application.getState(key);
    const raw: unknown = Array.isArray(value) ? value[0] : value;
    const parsed =
        typeof raw === "number"
            ? raw
            : typeof raw === "string"
              ? parseInt(raw)
              : NaN;
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100
        ? parsed
        : fallback;
}

/**
 * Series with at least this many unread chapters (1 = any, else a percentage)
 * are not checked for updates. Off by default: a series being read nearly always
 * has unread chapters, and its new ones would never be found.
 */
export function getSkipUnreadThreshold(): number {
    return readThreshold(SKIP_UNREAD_KEY, 0);
}

export function getSkipNewThreshold(): number {
    return readThreshold(SKIP_NEW_KEY, 0);
}

/**
 * Publication statuses ("Completed"...) that are not checked for updates
 */
export function getSkipStatuses(): string[] {
    const value = Application.getState(SKIP_STATUS_KEY);
    return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === "string")
        : [];
}

/**
 * Clears every setting except the server URL and the API key
 */
export function resetSettings(): void {
    const keys = [
        "kavita_page_size",
        "kavita_enable_recursive_search",
        DISCOVER_ORDER_KEY,
        OPTIMIZE_UPDATES_KEY,
        SKIP_UNREAD_KEY,
        SKIP_NEW_KEY,
        SKIP_STATUS_KEY,
        USE_AGE_RATINGS_KEY,
        DEFAULT_LANGUAGE_KEY,
        SHOW_STATUS_ICONS_KEY,
        SHOW_RATING_ICONS_KEY,
        ...DISCOVER_SECTION_TOGGLES.map((section) =>
            getDiscoverSectionStateKey(section.id),
        ),
    ];
    for (const key of keys) Application.setState(undefined, key);
}
