import { ContentRating } from "@paperback/types";

// Kavita AgeRating enum values from which a series is mature, then adult
export const MATURE_AGE_RATING = 9; // MA15+
export const ADULT_AGE_RATING = 12; // R18+

/**
 * Paperback content rating of a Kavita age rating. Unknown ratings are treated
 * as everyone.
 *
 * Every item given to Paperback must carry a content rating: the covers of the
 * carousel items without one are not shown.
 */
export function contentRatingFor(ageRating: number | undefined): ContentRating {
    if (ageRating === undefined) return ContentRating.EVERYONE;
    if (ageRating >= ADULT_AGE_RATING) return ContentRating.ADULT;
    if (ageRating >= MATURE_AGE_RATING) return ContentRating.MATURE;
    return ContentRating.EVERYONE;
}
