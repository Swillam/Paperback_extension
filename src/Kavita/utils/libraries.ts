import { getKavitaUrl } from "../settings";
import { fetchJSON } from "./CommonUtils";

// Kavita LibraryType values made of text, which Paperback cannot display
const BOOK_LIBRARY_TYPES = [2, 4]; // books, light novels

/**
 * Libraries the user can read in Paperback
 */
export async function fetchReadableLibraries(): Promise<Kavita.AllLibraries> {
    const libraries = await fetchJSON<Kavita.AllLibraries>({
        url: `${getKavitaUrl()}/Library/libraries`,
        method: "GET",
    });
    return libraries.filter(({ type }) => !BOOK_LIBRARY_TYPES.includes(type));
}
