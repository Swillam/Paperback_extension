import {
    getKavitaApiKey,
    getKavitaUrl,
    getShowRatingIcons,
    getShowStatusIcons,
} from "../settings";
import { FILTER_COMPARISON, FILTER_FIELD } from "../utils/filters";
import { RATING_ICONS, STATUS_ICONS } from "../utils/icons";
import { fetchSeriesIdsWhere } from "../utils/series";
import { TtlCache } from "../utils/TtlCache";

const ICON_CACHE_TTL_MS = 10 * 60_000;

type Icons = Map<string, string>;

/**
 * Line shown under the title of a series: its icons, then the text if any
 */
export type SubtitleLookup = (
    seriesId: number | string,
    text?: string,
) => string | undefined;

/**
 * Status and rating icons of the series shown in lists. Kavita's lists give
 * neither, but they can be filtered by them: each group of series is asked once
 * and remembered for a while. Nothing is asked for the icons turned off.
 */
export class IconProvider {
    // Keeps the promise, so the sections loading together share the requests
    private cache = new TtlCache<Promise<Icons>>(ICON_CACHE_TTL_MS);

    async getSubtitles(): Promise<SubtitleLookup> {
        const none: Icons = new Map();
        const [ratings, statuses] = await Promise.all([
            getShowRatingIcons()
                ? this.load("rating", () => this.fetchRatingIcons())
                : none,
            getShowStatusIcons()
                ? this.load("status", () => this.fetchStatusIcons())
                : none,
        ]);

        return (seriesId, text) => {
            const id = `${seriesId}`;
            const icons = `${ratings.get(id) ?? ""}${statuses.get(id) ?? ""}`;
            return [icons, text].filter(Boolean).join(" ") || undefined;
        };
    }

    private async load(
        kind: string,
        fetchIcons: () => Promise<Icons>,
    ): Promise<Icons> {
        const key = `${kind}|${getKavitaUrl()}|${getKavitaApiKey()}`;
        let icons = this.cache.get(key);
        if (!icons) {
            icons = fetchIcons();
            this.cache.set(key, icons);
        }

        try {
            return await icons;
        } catch (error) {
            // A list without icons is better than no list: try again next time
            console.log(`Could not load the ${kind} icons: ${String(error)}`);
            this.cache.delete(key);
            return new Map();
        }
    }

    private async fetchStatusIcons(): Promise<Icons> {
        const groups = await Promise.all(
            STATUS_ICONS.map(async ({ status, icon }) => ({
                icon,
                ids: await fetchSeriesIdsWhere(
                    FILTER_FIELD.publicationStatus,
                    FILTER_COMPARISON.Equal,
                    status,
                ),
            })),
        );
        return iconsOf(groups);
    }

    private async fetchRatingIcons(): Promise<Icons> {
        // From the lowest rating to the highest: the last icon set is the right one
        const groups = await Promise.all(
            RATING_ICONS.map(async ({ from, icon }) => ({
                icon,
                ids: await fetchSeriesIdsWhere(
                    FILTER_FIELD.ageRating,
                    FILTER_COMPARISON.GreaterThanEqual,
                    from,
                ),
            })),
        );
        return iconsOf(groups);
    }
}

function iconsOf(groups: { icon: string; ids: Set<string> }[]): Icons {
    const icons: Icons = new Map();
    for (const { icon, ids } of groups) {
        for (const id of ids) icons.set(id, icon);
    }
    return icons;
}
