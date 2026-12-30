import { ContentRating } from "@paperback/types";
import { getKavitaApiKey, getKavitaUrl, getUseAgeRatings } from "../settings";
import {
    FILTER_COMBINATION,
    FILTER_COMPARISON,
    FILTER_FIELD,
} from "../utils/filters";
import { ADULT_AGE_RATING, MATURE_AGE_RATING } from "../utils/rating";
import { fetchAllSeries } from "../utils/series";
import { TtlCache } from "../utils/TtlCache";

const RATING_CACHE_TTL_MS = 10 * 60_000;

export type RatingLookup = (seriesId: number | string) => ContentRating;

const everyone: RatingLookup = () => ContentRating.EVERYONE;

/**
 * Content rating of the series shown in lists. Kavita's lists do not give the
 * age rating of a series, but they can be filtered by it: the mature and the
 * adult series are asked once and remembered for a while.
 */
export class RatingProvider {
    // Keeps the promise, so the sections loading together share the requests
    private cache = new TtlCache<Promise<RatingLookup>>(RATING_CACHE_TTL_MS);

    async getRatings(): Promise<RatingLookup> {
        if (!getUseAgeRatings()) return everyone;

        const key = `${getKavitaUrl()}|${getKavitaApiKey()}`;
        let ratings = this.cache.get(key);
        if (!ratings) {
            ratings = this.fetchRatings();
            this.cache.set(key, ratings);
        }

        try {
            return await ratings;
        } catch (error) {
            // A list without ratings is better than no list: try again next time
            console.log(`Could not load the age ratings: ${String(error)}`);
            this.cache.delete(key);
            return everyone;
        }
    }

    private async fetchRatings(): Promise<RatingLookup> {
        const [mature, adult] = await Promise.all([
            this.seriesRatedAtLeast(MATURE_AGE_RATING),
            this.seriesRatedAtLeast(ADULT_AGE_RATING),
        ]);

        return (seriesId) => {
            if (adult.has(`${seriesId}`)) return ContentRating.ADULT;
            if (mature.has(`${seriesId}`)) return ContentRating.MATURE;
            return ContentRating.EVERYONE;
        };
    }

    private async seriesRatedAtLeast(ageRating: number): Promise<Set<string>> {
        const series = await fetchAllSeries({
            statements: [
                {
                    comparison: FILTER_COMPARISON.GreaterThanEqual,
                    field: FILTER_FIELD.ageRating,
                    value: `${ageRating}`,
                },
            ],
            combination: FILTER_COMBINATION.And,
        });
        return new Set(series.map((item) => `${item.id}`));
    }
}
