import type { JSONObject, SearchQuery } from "@paperback/types";

// Kavita FilterField enum values
export const FILTER_FIELD = {
    seriesName: 1,
    publicationStatus: 2,
    ageRating: 4,
    tags: 6,
    translators: 8,
    characters: 9,
    publisher: 10,
    editor: 11,
    coverArtist: 12,
    letterer: 13,
    colorist: 14,
    inker: 15,
    penciller: 16,
    writers: 17,
    genres: 18,
    libraries: 19,
    readProgress: 20,
} as const;

// Kavita FilterComparison enum values
export const FILTER_COMPARISON = {
    Equal: 0,
    GreaterThan: 1,
    GreaterThanEqual: 2,
    LessThan: 3,
    Contains: 5,
    MustContains: 6,
    // "contains" for names: case-insensitive, matches inside the name
    Matches: 7,
    NotContains: 8,
} as const;

// Kavita FilterCombination enum values
export const FILTER_COMBINATION = {
    Or: 0,
    And: 1,
} as const;

export interface FilterGroup {
    statements: Kavita.FilterStatementDto[];
    combination: number;
}

/**
 * How to run a tag search against Kavita, whose filter DTO only has ONE
 * combination operator for all its statements.
 * - `main` is the request to page through.
 * - `excluded`, when present, is a second request whose results must be
 *   removed from the main results (used when include/exclude operators
 *   cannot be expressed in a single request).
 */
export interface FilterPlan {
    main: FilterGroup | undefined;
    excluded: FilterGroup | undefined;
    // Conditions that every result must also satisfy, when they cannot be
    // merged in `main`: the results are intersected with this request
    required: FilterGroup | undefined;
    // Same thing for the series of a person
    person?: FilterGroup;
}

// Every role a person can have in a series
const PERSON_FIELDS = [
    FILTER_FIELD.characters,
    FILTER_FIELD.publisher,
    FILTER_FIELD.editor,
    FILTER_FIELD.coverArtist,
    FILTER_FIELD.letterer,
    FILTER_FIELD.colorist,
    FILTER_FIELD.inker,
    FILTER_FIELD.penciller,
    FILTER_FIELD.writers,
    FILTER_FIELD.translators,
];

/**
 * Series in which one of the people has any role
 */
export function personStatements(ids: number[]): Kavita.FilterStatementDto[] {
    return ids.flatMap((id) =>
        PERSON_FIELDS.map((field) => ({
            comparison: FILTER_COMPARISON.Contains,
            field,
            value: `${id}`,
        })),
    );
}

/**
 * Ids of the people with a name: the ones who have exactly this name, else the
 * ones whose name contains it. Kavita can hold a person under several ids.
 */
export function findPeople(
    people: { id: number; name: string }[],
    name: string,
): number[] {
    const normalize = (text: string) => text.trim().toLowerCase();
    const wanted = normalize(name);
    const matching = (test: (candidate: string) => boolean) => [
        ...new Set(
            people.filter((p) => test(normalize(p.name))).map(({ id }) => id),
        ),
    ];
    const exact = matching((candidate) => candidate === wanted);
    return exact.length > 0
        ? exact
        : matching((candidate) => candidate.includes(wanted));
}

// Genres, people or tags chosen in the search form, by id
export type TagChoices = Record<string, "included" | "excluded">;

/**
 * Choices of the search form, saved by Paperback with the search. The single
 * choices are lists of one id (as the form elements want them), empty for "any".
 */
export interface KavitaSearchMetadata extends JSONObject {
    library?: string[];
    status?: string[];
    readState?: string[];
    // Name of someone who worked on the series
    person?: string;
    includeOperator?: string[];
    excludeOperator?: string[];
    tags?: Record<string, TagChoices>;
}

export type KavitaSearchQuery = SearchQuery<KavitaSearchMetadata>;

// Kavita field of each group of tags of the search form
export const TAG_GROUP_FIELDS: Record<string, number> = {
    genres: FILTER_FIELD.genres,
    people: FILTER_FIELD.writers,
    tags: FILTER_FIELD.tags,
};

// Kavita PublicationStatus enum values
export const PUBLICATION_STATUS_OPTIONS = [
    { id: "0", title: "Ongoing" },
    { id: "1", title: "Hiatus" },
    { id: "2", title: "Completed" },
    { id: "3", title: "Cancelled" },
    { id: "4", title: "Ended" },
];

export const READ_STATE_OPTIONS = [
    { id: "unread", title: "Unread" },
    { id: "reading", title: "In progress" },
    { id: "read", title: "Read" },
];

/**
 * Id of a genre, tag or person in the search filters ("genres-25:Slice_of_Life")
 */
export function searchTagId(
    group: string,
    id: number | string,
    title: string,
): string {
    return `${group}-${id}:${title.replaceAll(" ", "_")}`;
}

/**
 * Extracts the numeric Kavita id from the tag ids used in the UI:
 * "genres-25:Comedy" (search filters) and "25:Comedy" (discover).
 * Kavita's filters expect ids, not titles.
 */
export function extractTagId(tagId: string): string | undefined {
    return /^(?:[a-z]+-)?(\d+)(?::|$)/.exec(tagId)?.[1];
}

/**
 * Reads the include/exclude tags and operators selected in the search filters.
 */
export function parseFilters(query: KavitaSearchQuery): {
    include: Kavita.FilterStatementDto[];
    exclude: Kavita.FilterStatementDto[];
    includeCombination: number;
    excludeCombination: number;
} {
    const include: Kavita.FilterStatementDto[] = [];
    const exclude: Kavita.FilterStatementDto[] = [];
    const metadata = query.metadata ?? {};
    const includeCombination =
        metadata.includeOperator?.[0] === "OR"
            ? FILTER_COMBINATION.Or
            : FILTER_COMBINATION.And;
    const excludeCombination =
        metadata.excludeOperator?.[0] === "AND"
            ? FILTER_COMBINATION.And
            : FILTER_COMBINATION.Or;

    for (const [group, field] of Object.entries(TAG_GROUP_FIELDS)) {
        for (const [tagId, status] of Object.entries(
            metadata.tags?.[group] ?? {},
        )) {
            const id = extractTagId(tagId);
            if (id === undefined) continue;

            const statement = {
                comparison: FILTER_COMPARISON.Contains,
                field: field,
                value: id,
            };
            if (status === "included") include.push(statement);
            else if (status === "excluded") exclude.push(statement);
        }
    }

    return { include, exclude, includeCombination, excludeCombination };
}

/**
 * Turns the selected filters into the Kavita requests to run.
 *
 * "Exclude operator OR" means "drop series having ANY excluded tag", which is
 * "NOT tag1 AND NOT tag2" for Kavita; "AND" means "drop series having ALL of
 * them", i.e. "NOT tag1 OR NOT tag2". When that cannot be combined with the
 * include statements in one request, the excluded series are fetched
 * separately and removed from the results.
 */
function buildTagPlan(query: KavitaSearchQuery): Omit<FilterPlan, "required"> {
    const { include, exclude, includeCombination, excludeCombination } =
        parseFilters(query);

    if (include.length === 0 && exclude.length === 0) {
        return { main: undefined, excluded: undefined };
    }

    const negate = (
        statements: Kavita.FilterStatementDto[],
    ): Kavita.FilterStatementDto[] =>
        statements.map((s) => ({
            ...s,
            comparison: FILTER_COMPARISON.NotContains,
        }));

    // Only includes
    if (exclude.length === 0) {
        return {
            main: { statements: include, combination: includeCombination },
            excluded: undefined,
        };
    }

    const excludeAny = excludeCombination === FILTER_COMBINATION.Or;

    // Only excludes
    if (include.length === 0) {
        return {
            main: {
                statements: negate(exclude),
                combination: excludeAny
                    ? FILTER_COMBINATION.And
                    : FILTER_COMBINATION.Or,
            },
            excluded: undefined,
        };
    }

    // Includes and "exclude any" fit in one request when includes are ANDed
    // (or a single include, where AND and OR are the same)
    if (
        excludeAny &&
        (includeCombination === FILTER_COMBINATION.And || include.length === 1)
    ) {
        return {
            main: {
                statements: [...include, ...negate(exclude)],
                combination: FILTER_COMBINATION.And,
            },
            excluded: undefined,
        };
    }

    // Otherwise: includes first, then remove the series matching the excluded tags
    return {
        main: { statements: include, combination: includeCombination },
        excluded: { statements: exclude, combination: excludeCombination },
    };
}

/**
 * Library, publication status and read state selected in the search form,
 * as statements that must all be satisfied.
 */
export function parseConstraints(
    query: KavitaSearchQuery,
): Kavita.FilterStatementDto[] {
    const statements: Kavita.FilterStatementDto[] = [];
    const metadata = query.metadata ?? {};
    const library = metadata.library?.[0] ?? "";
    const status = metadata.status?.[0] ?? "";
    const readState = metadata.readState?.[0];
    const progress = (comparison: number, percent: string) => ({
        comparison,
        field: FILTER_FIELD.readProgress,
        value: percent,
    });

    if (/^\d+$/.test(library)) {
        statements.push({
            comparison: FILTER_COMPARISON.Equal,
            field: FILTER_FIELD.libraries,
            value: library,
        });
    }
    if (/^\d+$/.test(status)) {
        statements.push({
            comparison: FILTER_COMPARISON.Equal,
            field: FILTER_FIELD.publicationStatus,
            value: status,
        });
    }
    if (readState === "unread") {
        statements.push(progress(FILTER_COMPARISON.Equal, "0"));
    } else if (readState === "reading") {
        statements.push(
            progress(FILTER_COMPARISON.GreaterThan, "0"),
            progress(FILTER_COMPARISON.LessThan, "100"),
        );
    } else if (readState === "read") {
        statements.push(progress(FILTER_COMPARISON.Equal, "100"));
    }

    return statements;
}

/**
 * Turns the selected filters into the Kavita requests to run: tags with their
 * include/exclude operators, plus the dropdown constraints (library, status,
 * read state) which are merged in the main request whenever it is ANDed.
 */
export function buildFilterPlan(query: KavitaSearchQuery): FilterPlan {
    const plan = buildTagPlan(query);
    const constraints = parseConstraints(query);

    if (constraints.length === 0) return { ...plan, required: undefined };

    if (!plan.main) {
        return {
            ...plan,
            main: {
                statements: constraints,
                combination: FILTER_COMBINATION.And,
            },
            required: undefined,
        };
    }

    // AND (or a single statement, where AND and OR are the same) can take more statements
    if (
        plan.main.combination === FILTER_COMBINATION.And ||
        plan.main.statements.length <= 1
    ) {
        return {
            ...plan,
            main: {
                statements: [...plan.main.statements, ...constraints],
                combination: FILTER_COMBINATION.And,
            },
            required: undefined,
        };
    }

    return {
        ...plan,
        required: {
            statements: constraints,
            combination: FILTER_COMBINATION.And,
        },
    };
}
