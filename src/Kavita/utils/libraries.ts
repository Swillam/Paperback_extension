import { getKavitaUrl } from "../settings";
import { fetchJSON } from "./CommonUtils";

/**
 * Libraries the user can read
 */
export async function fetchLibraries(): Promise<Kavita.AllLibraries> {
    return fetchJSON<Kavita.AllLibraries>({
        url: `${getKavitaUrl()}/Library/libraries`,
        method: "GET",
    });
}
