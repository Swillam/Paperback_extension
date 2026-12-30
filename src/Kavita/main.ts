import {
    AdvancedSearchForm,
    Chapter,
    ChapterDetails,
    ChapterProviding,
    ChapterReadActionQueueProcessingResult,
    DiscoverSection,
    DiscoverSectionItem,
    DiscoverSectionProviding,
    Extension,
    Form,
    ManagedCollection,
    ManagedCollectionChange,
    ManagedCollectionChangeFailure,
    ManagedCollectionItems,
    ManagedCollectionProviding,
    MangaProgress,
    MangaProgressProviding,
    MangaProviding,
    PagedResults,
    SearchResultItem,
    SearchResultsProviding,
    SettingsFormProviding,
    SortingOption,
    SourceManga,
    TrackedMangaChapterReadAction,
    UpdateManager,
} from "@paperback/types";
import { SettingsForm } from "./forms/SettingsForm";
import { KavitaInterceptor } from "./KavitaInterceptor";
import { KavitaRateLimiter, RATE_LIMIT } from "./KavitaRateLimiter";
import { ChapterProvider } from "./providers/ChapterProvider";
import { CollectionProvider } from "./providers/CollectionProvider";
import { DiscoverProvider } from "./providers/DiscoverProvider";
import { IconProvider } from "./providers/IconProvider";
import { MangaProvider } from "./providers/MangaProvider";
import { ProgressProvider } from "./providers/ProgressProvider";
import { RatingProvider } from "./providers/RatingProvider";
import { SearchProvider } from "./providers/SearchProvider";
import type { KavitaSearchQuery } from "./utils/filters";

// Should match the capabilities which you defined in pbconfig.ts
type KavitaImplementation = SettingsFormProviding &
    Extension &
    DiscoverSectionProviding &
    SearchResultsProviding &
    MangaProviding &
    ChapterProviding &
    MangaProgressProviding &
    ManagedCollectionProviding;

// Main extension class
export class KavitaExtension implements KavitaImplementation {
    // Kavita is the user's own server, without a limit of its own: this one only
    // spreads the bursts, such as the home screen
    mainRateLimiter = new KavitaRateLimiter("main", RATE_LIMIT);

    // Implementation of the main interceptor
    mainInterceptor = new KavitaInterceptor("main");

    // Shared, so the age ratings and the icons are only asked once
    private ratingProvider: RatingProvider = new RatingProvider();
    private iconProvider: IconProvider = new IconProvider();
    private chapterProvider: ChapterProvider = new ChapterProvider(() =>
        this.mainInterceptor.getAuthorizationString(),
    );
    private mangaProvider: MangaProvider = new MangaProvider(
        this.chapterProvider,
    );
    private searchProvider: SearchProvider = new SearchProvider(
        this.ratingProvider,
        this.iconProvider,
    );
    private collectionProvider: CollectionProvider = new CollectionProvider(
        this.ratingProvider,
    );
    private discoverProvider: DiscoverProvider = new DiscoverProvider(
        this.ratingProvider,
        this.iconProvider,
    );
    private progressProvider: ProgressProvider = new ProgressProvider(
        this.chapterProvider,
    );

    // Method from the Extension interface which we implement, initializes the rate limiter, interceptor, discover sections and search filters
    async initialise(): Promise<void> {
        this.mainRateLimiter.registerInterceptor();
        this.mainInterceptor.registerInterceptor();

        if (Application.isResourceLimited) return;
    }

    // MangaProviding implementation
    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        return this.mangaProvider.getMangaDetails(mangaId);
    }

    // Form of the search filters
    async getAdvancedSearchForm(
        query: KavitaSearchQuery,
    ): Promise<AdvancedSearchForm> {
        return this.searchProvider.getAdvancedSearchForm(query);
    }

    // Populates search
    async getSearchResults(
        query: KavitaSearchQuery,
        metadata: Kavita.Metadata,
        sortingOption?: SortingOption,
    ): Promise<PagedResults<SearchResultItem>> {
        return this.searchProvider.getSearchResults(
            query,
            metadata,
            sortingOption,
        );
    }

    async getSortingOptions(): Promise<SortingOption[]> {
        return this.searchProvider.getSortingOptions();
    }

    // ChapterProviding implementation
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        return this.chapterProvider.getChapters(sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        return this.chapterProvider.getChapterDetails(chapter);
    }

    async processTitlesForUpdates(updateManager: UpdateManager): Promise<void> {
        return this.chapterProvider.processTitlesForUpdates(updateManager);
    }

    async getSettingsForm(): Promise<Form> {
        return new SettingsForm();
    }

    // MangaProgressProviding implementation
    async getMangaProgressManagementForm(
        sourceManga: SourceManga,
    ): Promise<Form> {
        return this.progressProvider.getMangaProgressManagementForm(
            sourceManga,
        );
    }

    async getMangaProgress(
        sourceManga: SourceManga,
    ): Promise<MangaProgress | undefined> {
        return this.progressProvider.getMangaProgress(sourceManga);
    }

    async processChapterReadActionQueue(
        actions: TrackedMangaChapterReadAction[],
    ): Promise<ChapterReadActionQueueProcessingResult> {
        return this.progressProvider.processChapterReadActionQueue(actions);
    }

    // ManagedCollectionProviding implementation
    async getManagedCollections(): Promise<ManagedCollection[]> {
        return this.collectionProvider.getManagedCollections();
    }

    async getManagedCollectionItems(
        collections: ManagedCollection[],
    ): Promise<ManagedCollectionItems[]> {
        return this.collectionProvider.getManagedCollectionItems(collections);
    }

    async applyManagedCollectionChanges(
        changes: ManagedCollectionChange[],
    ): Promise<ManagedCollectionChangeFailure[]> {
        return this.collectionProvider.applyManagedCollectionChanges(changes);
    }

    // DiscoverSectionProviding implementation
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return this.discoverProvider.getDiscoverSections();
    }

    async getDiscoverSectionItems(
        section: DiscoverSection,
        metadata: Kavita.Metadata | undefined,
    ): Promise<PagedResults<DiscoverSectionItem>> {
        return this.discoverProvider.getDiscoverSectionItems(section, metadata);
    }
}

export const Kavita = new KavitaExtension();
