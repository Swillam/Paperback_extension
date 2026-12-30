import { KAVITA_PUBLICATION_STATUS } from "./CommonUtils";
import { ADULT_AGE_RATING, MATURE_AGE_RATING } from "./rating";

// Same icons as the MangaDex extension, by Kavita publication status
export const STATUS_ICONS: { status: number; icon: string }[] = [
    { status: 0, icon: "▶️" },
    { status: 2, icon: "✅" },
    { status: 1, icon: "⏸️" },
    { status: 3, icon: "❌" },
    { status: 4, icon: "📕" },
];

// Same icons as the MangaDex extension, from the Kavita age rating they start at.
// Below the first one the rating is unknown or pending: no icon
export const RATING_ICONS: { from: number; icon: string; name: string }[] = [
    { from: 2, icon: "🟢", name: "Everyone" },
    { from: 8, icon: "🟡", name: "Teen" },
    { from: MATURE_AGE_RATING, icon: "🟠", name: "Mature" },
    { from: ADULT_AGE_RATING, icon: "🔞", name: "Adult" },
];

export const STATUS_ICON_LEGEND = STATUS_ICONS.map(
    ({ status, icon }) => `${icon} ${KAVITA_PUBLICATION_STATUS[status]}`,
).join(", ");

export const RATING_ICON_LEGEND = RATING_ICONS.map(
    ({ icon, name }) => `${icon} ${name}`,
).join(", ");
