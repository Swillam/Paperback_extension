import type {
    MangaInfoExtra,
    MangaInfoRelationItem,
    MangaInfoStaffItem,
} from "@paperback/types";
import { coverUrl, personCoverUrl } from "./images";

/**
 * Id of the staff section. Paperback fills the row of the search form that has
 * the same id when a person is tapped.
 */
export const PERSON_SEARCH_ID = "person";

const ROLES: [keyof Kavita.SeriesStaff, string][] = [
    ["writers", "Writer"],
    ["pencillers", "Artist"],
    ["coverArtists", "Cover Artist"],
    ["inkers", "Inker"],
    ["colorists", "Colorist"],
    ["letterers", "Letterer"],
    ["editors", "Editor"],
    ["translators", "Translator"],
];

const RELATIONS: [keyof Kavita.RelatedSeries, string][] = [
    ["parent", "Parent"],
    ["prequels", "Prequel"],
    ["sequels", "Sequel"],
    ["sideStories", "Side Story"],
    ["spinOffs", "Spin-Off"],
    ["adaptations", "Adaptation"],
    ["alternativeVersions", "Alternative Version"],
    ["alternativeSettings", "Alternative Setting"],
    ["editions", "Edition"],
    ["annuals", "Annual"],
    ["contains", "Contains"],
    ["characters", "Character"],
    ["cameos", "Cameo"],
    ["doujinshis", "Doujinshi"],
    ["others", "Other"],
];

/**
 * People who made the series, each of them once with all their roles. Kavita
 * can hold the same person under several ids: the name tells them apart.
 */
export function staffItems(
    staff: Partial<Kavita.SeriesStaff>,
    baseUrl: string,
    apiKey: string,
): MangaInfoStaffItem[] {
    const people = new Map<string, { id: number; roles: string[] }>();
    for (const [field, role] of ROLES) {
        for (const { id, name } of staff[field] ?? []) {
            const key = name.trim();
            if (key === "") continue;
            const person = people.get(key) ?? { id, roles: [] };
            if (!person.roles.includes(role)) person.roles.push(role);
            people.set(key, person);
        }
    }

    return [...people].map(([name, { id, roles }]) => ({
        id: name,
        staff: {
            imageUrl: personCoverUrl(baseUrl, id, apiKey),
            title: name,
            subtitle: roles.join(", "),
        },
    }));
}

/**
 * Related series, each of them once with its closest relation
 */
export function relationItems(
    related: Partial<Kavita.RelatedSeries>,
    baseUrl: string,
    apiKey: string,
): MangaInfoRelationItem[] {
    const items = new Map<number, MangaInfoRelationItem>();
    for (const [field, relation] of RELATIONS) {
        for (const { id, name } of related[field] ?? []) {
            if (items.has(id)) continue;
            items.set(id, {
                id: `${id}`,
                imageUrl: coverUrl(baseUrl, id, apiKey),
                title: name,
                subtitle: relation,
            });
        }
    }
    return [...items.values()];
}

/**
 * Extra sections of the title page. The empty ones are left out.
 */
export function seriesExtras(
    staff: Partial<Kavita.SeriesStaff>,
    related: Partial<Kavita.RelatedSeries>,
    baseUrl: string,
    apiKey: string,
): MangaInfoExtra[] {
    const extras: MangaInfoExtra[] = [
        {
            type: "relation",
            id: "related",
            title: "Related Series",
            items: relationItems(related, baseUrl, apiKey),
        },
        {
            type: "staff",
            id: PERSON_SEARCH_ID,
            title: "Staff",
            items: staffItems(staff, baseUrl, apiKey),
        },
    ];
    return extras.filter(({ items }) => items.length > 0);
}
