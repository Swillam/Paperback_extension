import { getKavitaUrl } from "../settings";
import { fetchJSON } from "./CommonUtils";
import { FILTER_COMBINATION, type FilterGroup } from "./filters";

// Series asked per request when a whole list is needed
const FULL_LIST_PAGE_SIZE = 1000;
// Safety net against an endless loop if the server ignores the page number
const FULL_LIST_MAX_PAGES = 20;

export interface SeriesSort {
    sortField: number;
    isAscending: boolean;
}

const SORT_BY_NAME: SeriesSort = { sortField: 1, isAscending: true };

/**
 * One page (1-based) of the series matching a filter
 */
export async function fetchSeriesPage(
    group: FilterGroup,
    page: number,
    pageSize: number,
    sort: SeriesSort = SORT_BY_NAME,
): Promise<Kavita.SerieResponse[]> {
    const series = await fetchJSON<Kavita.SerieResponse[] | null>({
        url: `${getKavitaUrl()}/Series/all-v2?PageNumber=${page}&PageSize=${pageSize}`,
        method: "POST",
        body: JSON.stringify({
            id: 0,
            name: "paperback",
            statements: group.statements,
            combination: group.combination,
            sortOptions: sort,
            limitTo: 0,
        }),
    });
    return series ?? [];
}

/**
 * Every series matching a filter
 */
export async function fetchAllSeries(
    group: FilterGroup,
    sort: SeriesSort = SORT_BY_NAME,
): Promise<Kavita.SerieResponse[]> {
    const all: Kavita.SerieResponse[] = [];
    for (let page = 1; page <= FULL_LIST_MAX_PAGES; page++) {
        const series = await fetchSeriesPage(
            group,
            page,
            FULL_LIST_PAGE_SIZE,
            sort,
        );
        all.push(...series);
        if (series.length < FULL_LIST_PAGE_SIZE) break;
    }
    return all;
}

/**
 * Ids of the series satisfying one condition
 */
export async function fetchSeriesIdsWhere(
    field: number,
    comparison: number,
    value: number,
): Promise<Set<string>> {
    const series = await fetchAllSeries({
        statements: [{ comparison, field, value: `${value}` }],
        combination: FILTER_COMBINATION.And,
    });
    return new Set(series.map(({ id }) => `${id}`));
}
