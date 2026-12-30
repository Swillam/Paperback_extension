import {
    ManagedCollection,
    ManagedCollectionChange,
    ManagedCollectionChangeFailure,
    ManagedCollectionItems,
    SourceManga,
} from "@paperback/types";
import { getKavitaApiKey, getKavitaUrl } from "../settings";
import {
    collectionManagedId,
    CollectionRef,
    parseCollectionRef,
    WANT_TO_READ_ID,
} from "../utils/collections";
import { fetchJSON, sendChecked } from "../utils/CommonUtils";
import { coverUrl } from "../utils/images";
import { seriesToSourceManga, toSeriesIds } from "../utils/manga";
import { RatingProvider } from "./RatingProvider";

const PAGE_SIZE = 100;
// Safety net against an endless loop if the server ignores the page number
const MAX_PAGES = 50;

/**
 * Exposes Kavita's "Want to Read" list and the user's collections as Paperback
 * library collections
 */
export class CollectionProvider {
    constructor(private ratingProvider = new RatingProvider()) {}

    async getManagedCollections(): Promise<ManagedCollection[]> {
        const collections = await fetchJSON<Kavita.CollectionTag[]>({
            url: `${getKavitaUrl()}/Collection?ownedOnly=true`,
            method: "GET",
        });

        return [
            { id: WANT_TO_READ_ID, title: "Want to Read" },
            ...collections.map((collection) => ({
                id: collectionManagedId(collection.id),
                title: collection.title,
            })),
        ];
    }

    /**
     * Series of each collection. One that cannot be read fails the whole call:
     * given as empty, its series would look removed.
     */
    async getManagedCollectionItems(
        collections: ManagedCollection[],
    ): Promise<ManagedCollectionItems[]> {
        return Promise.all(
            collections.map(async (collection) => ({
                collectionId: collection.id,
                items: await this.fetchCollection(collection),
            })),
        );
    }

    private async fetchCollection(
        collection: ManagedCollection,
    ): Promise<SourceManga[]> {
        const ref = this.parse(collection);
        const kavitaUrl = getKavitaUrl();
        const apiKey = getKavitaApiKey();
        const ratingOf = await this.ratingProvider.getRatings();
        const mangas: SourceManga[] = [];

        for (let page = 1; page <= MAX_PAGES; page++) {
            const series = await this.fetchPage(ref, page);

            for (const item of series) {
                mangas.push(
                    seriesToSourceManga(
                        item,
                        coverUrl(kavitaUrl, item.id, apiKey),
                        ratingOf(item.id),
                    ),
                );
            }

            if (series.length < PAGE_SIZE) break;
        }

        return mangas;
    }

    /**
     * Sends the changes, one request per collection, and returns the ones that
     * failed. A title being moved is only removed once it was added.
     */
    async applyManagedCollectionChanges(
        changes: ManagedCollectionChange[],
    ): Promise<ManagedCollectionChangeFailure[]> {
        const failures = new Map<string, string>();
        const run = async (
            action: "add" | "remove",
            collectionOf: (
                change: ManagedCollectionChange,
            ) => ManagedCollection | undefined,
        ) => {
            const groups = new Map<
                string,
                {
                    collection: ManagedCollection;
                    changes: ManagedCollectionChange[];
                }
            >();
            for (const change of changes) {
                const collection = collectionOf(change);
                if (!collection || failures.has(change.id)) continue;
                if (toSeriesIds([change.sourceManga]).length === 0) {
                    failures.set(change.id, "Not a Kavita series");
                    continue;
                }
                const group = groups.get(collection.id) ?? {
                    collection,
                    changes: [],
                };
                group.changes.push(change);
                groups.set(collection.id, group);
            }

            for (const group of groups.values()) {
                const seriesIds = toSeriesIds(
                    group.changes.map((change) => change.sourceManga),
                );
                try {
                    await this[action](group.collection, seriesIds);
                } catch (error) {
                    const reason =
                        error instanceof Error ? error.message : String(error);
                    for (const { id } of group.changes) {
                        failures.set(id, reason);
                    }
                }
            }
        };

        await run("add", (change) =>
            change.type === "remove" ? undefined : change.to,
        );
        await run("remove", (change) =>
            change.type === "add" ? undefined : change.from,
        );

        return [...failures].map(([changeId, reason]) => ({
            changeId,
            reason,
        }));
    }

    private async add(
        collection: ManagedCollection,
        seriesIds: number[],
    ): Promise<void> {
        const ref = this.parse(collection);
        if (ref.kind === "want-to-read") {
            await this.post("/want-to-read/add-series", { seriesIds });
            return;
        }
        await this.post("/Collection/update-for-series", {
            collectionTagId: ref.id,
            collectionTagTitle: collection.title,
            seriesIds,
        });
    }

    private async remove(
        collection: ManagedCollection,
        seriesIds: number[],
    ): Promise<void> {
        const ref = this.parse(collection);
        if (ref.kind === "want-to-read") {
            await this.post("/want-to-read/remove-series", { seriesIds });
            return;
        }
        // Kavita wants the whole collection back to remove series from it
        const tag = await fetchJSON<Kavita.CollectionTag>({
            url: `${getKavitaUrl()}/Collection/single?collectionId=${ref.id}`,
            method: "GET",
        });
        await this.post("/Collection/update-series", {
            tag,
            seriesIdsToRemove: seriesIds,
        });
    }

    private parse(collection: ManagedCollection): CollectionRef {
        const ref = parseCollectionRef(collection.id);
        if (!ref) {
            throw new Error(`Unknown Kavita collection: ${collection.id}`);
        }
        return ref;
    }

    private async fetchPage(
        ref: CollectionRef,
        page: number,
    ): Promise<Kavita.SerieResponse[]> {
        const kavitaUrl = getKavitaUrl();

        if (ref.kind === "collection") {
            return fetchJSON<Kavita.SerieResponse[]>({
                url: `${kavitaUrl}/Series/series-by-collection?collectionId=${ref.id}&PageNumber=${page}&PageSize=${PAGE_SIZE}`,
                method: "GET",
            });
        }

        return fetchJSON<Kavita.SerieResponse[]>({
            url: `${kavitaUrl}/want-to-read/v2?PageNumber=${page}&PageSize=${PAGE_SIZE}`,
            method: "POST",
            body: JSON.stringify({
                id: 0,
                name: "want-to-read",
                statements: [],
                combination: 1,
                sortOptions: { sortField: 1, isAscending: true },
                limitTo: 0,
            }),
        });
    }

    private async post(path: string, body: object): Promise<void> {
        await sendChecked({
            url: `${getKavitaUrl()}${path}`,
            method: "POST",
            body: JSON.stringify(body),
        });
    }
}
