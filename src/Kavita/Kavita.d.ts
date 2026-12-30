declare namespace Kavita {
    // A smart filter saved by the user (SmartFilterDto)
    interface SmartFilter {
        id: number;
        name: string;
        // The filter, encoded in a string: decode it with /Filter/decode
        filter: string;
        entityType: number;
    }

    // A Kavita collection (AppUserCollectionDto); sent back as is to update it
    interface CollectionTag {
        id: number;
        title: string;
        summary: string;
        promoted: boolean;
        itemCount: number;
        owner: string;
        [key: string]: unknown;
    }

    type ChapterResponse = Volume[];
    type AllLibraries = LibraryResponse[];

    export interface AuthenticateResponse {
        username: string;
        email: string;
        token: string;
        refreshToken: string;
        apiKey: string;
        preferences: Preferences;
        ageRestriction: AgeRestriction;
        kavitaVersion: string;
    }

    export interface Preferences {
        readingDirection: number;
        scalingOption: number;
        pageSplitOption: number;
        readerMode: number;
        layoutMode: number;
        emulateBook: boolean;
        backgroundColor: string;
        swipeToPaginate: boolean;
        autoCloseMenu: boolean;
        showScreenHints: boolean;
        allowAutomaticWebtoonReaderDetection: boolean;
        bookReaderMargin: number;
        bookReaderLineSpacing: number;
        bookReaderFontSize: number;
        bookReaderFontFamily: string;
        bookReaderTapToPaginate: boolean;
        bookReaderReadingDirection: number;
        bookReaderWritingStyle: number;
        theme: Theme;
        bookReaderThemeName: string;
        bookReaderLayoutMode: number;
        bookReaderImmersiveMode: boolean;
        globalPageLayoutMode: number;
        blurUnreadSummaries: boolean;
        promptForDownloadSize: boolean;
        noTransitions: boolean;
        collapseSeriesRelationships: boolean;
        shareReviews: boolean;
        locale: string;
        pdfTheme: number;
        pdfScrollMode: number;
        pdfLayoutMode: number;
        pdfSpreadMode: number;
        aniListScrobblingEnabled: boolean;
        wantToReadSync: boolean;
    }

    export interface Theme {
        id: number;
        name: string;
        normalizedName: string;
        fileName: string;
        isDefault: boolean;
        provider: number;
        previewUrls: string[];
        description: string;
        author: string;
        compatibleVersion: string;
        selector: string;
    }

    export interface AgeRestriction {
        ageRating: number;
        includeUnknowns: boolean;
    }

    export interface SearchResponse {
        libraries: Library[];
        series: Series[];
        collections: Collection[];
        readingLists: ReadingList[];
        persons: Person[];
        genres: Genre[];
        tags: Tag[];
        files: FileEntry[];
        chapters: Chapter[];
        bookmarks: Bookmark[];
    }

    export interface Library {
        id: number;
        name: string;
        lastScanned: string;
        type: number;
        coverImage: string;
        folderWatching: boolean;
        includeInDashboard: boolean;
        includeInRecommended: boolean;
        manageCollections: boolean;
        manageReadingLists: boolean;
        includeInSearch: boolean;
        allowScrobbling: boolean;
        folders: string[];
        collapseSeriesRelationships: boolean;
        libraryFileTypes: number[];
        excludePatterns: string[];
        allowMetadataMatching: boolean;
    }

    export interface Series {
        seriesId: number;
        name: string;
        originalName: string;
        sortName: string;
        localizedName: string;
        format: number;
        libraryName: string;
        libraryId: number;
    }

    export interface Collection {
        id: number;
        title: string;
        summary: string;
        promoted: boolean;
        ageRating: number;
        coverImage: string;
        primaryColor: string;
        secondaryColor: string;
        coverImageLocked: boolean;
        itemCount: number;
        owner: string;
        lastSyncUtc: string;
        source: number;
        sourceUrl: string;
        totalSourceCount: number;
        missingSeriesFromSource: string;
    }

    export interface ReadingList {
        id: number;
        title: string;
        summary: string;
        promoted: boolean;
        coverImageLocked: boolean;
        coverImage: string;
        primaryColor: string;
        secondaryColor: string;
        itemCount: number;
        startingYear: number;
        startingMonth: number;
        endingYear: number;
        endingMonth: number;
        ageRating: number;
    }

    export interface FileEntry {
        id: number;
        filePath: string;
        pages: number;
        bytes: number;
        format: number;
        created: string;
        extension: string;
    }

    export interface Bookmark {
        libraryId: number;
        volumeId: number;
        seriesId: number;
        chapterId: number;
        seriesName: string;
        localizedSeriesName: string;
    }

    interface Volume {
        id: number;
        minNumber: number;
        maxNumber: number;
        name: string;
        pages: number;
        pagesRead: number;
        lastModifiedUtc: string;
        createdUtc: string;
        created: string;
        lastModified: string;
        seriesId: number;
        chapters: Chapter[];
        minHoursToRead: number;
        maxHoursToRead: number;
        avgHoursToRead: number;
        wordCount: number;
        coverImage: string;
        primaryColor: string;
        secondaryColor: string;
    }

    interface ReadingStatus {
        volumeId: number;
        chapterId: number;
        pageNum: number;
        seriesId: number;
        libraryId: number;
        bookScrollId: number | null;
        lastModifiedUtc: string;
    }

    interface Chapter {
        id: number;
        range: string;
        number: string;
        minNumber: number;
        maxNumber: number;
        sortOrder: number;
        pages: number;
        isSpecial: boolean;
        title: string;
        files: ChapterFile[];
        pagesRead: number;
        lastReadingProgressUtc: string;
        lastReadingProgress: string;
        coverImageLocked: boolean;
        volumeId: number;
        createdUtc: string;
        lastModifiedUtc: string;
        created: string;
        releaseDate: string;
        titleName: string;
        summary: string | null;
        ageRating: number;
        wordCount: number;
        volumeTitle: string;
        minHoursToRead: number;
        maxHoursToRead: number;
        avgHoursToRead: number;
        webLinks: string;
        isbn: string;
        writers: Contributor[];
        coverArtists: Contributor[];
        publishers: Contributor[];
        characters: Contributor[];
        pencillers: Contributor[];
        inkers: Contributor[];
        imprints: Contributor[];
        colorists: Contributor[];
        letterers: Contributor[];
        editors: Contributor[];
        translators: Contributor[];
        teams: Contributor[];
        locations: Contributor[];
        genres: Genre[];
        tags: Genre[];
        publicationStatus: number;
        language: string | null;
        count: number;
        totalCount: number;
        languageLocked: boolean;
        summaryLocked: boolean;
        ageRatingLocked: boolean;
        publicationStatusLocked: boolean;
        genresLocked: boolean;
        tagsLocked: boolean;
        writerLocked: boolean;
        characterLocked: boolean;
        coloristLocked: boolean;
        editorLocked: boolean;
        inkerLocked: boolean;
        imprintLocked: boolean;
        lettererLocked: boolean;
        pencillerLocked: boolean;
        publisherLocked: boolean;
        translatorLocked: boolean;
        teamLocked: boolean;
        locationLocked: boolean;
        coverArtistLocked: boolean;
        releaseYearLocked: boolean;
        coverImage: string;
        primaryColor: string;
        secondaryColor: string;
    }

    interface ChapterFile {
        id: number;
        filePath: string;
        pages: number;
        bytes: number;
        format: number;
        created: string;
        extension: string;
    }

    interface Contributor {
        id: number;
        name: string;
        coverImageLocked: boolean;
        primaryColor: string;
        secondaryColor: string;
        coverImage: string;
        description: string;
        asin: string;
        aniListId: number;
        malId: number;
        hardcoverId: string;
    }

    interface Genre {
        id: number;
        title: string;
    }

    interface SerieResponse {
        id: number;
        name: string;
        originalName: string;
        localizedName: string;
        sortName: string;
        pages: number;
        coverImageLocked: boolean;
        pagesRead: number;
        latestReadDate: string;
        lastChapterAdded: string;
        lastChapterAddedUtc: string;
        userRating: number;
        hasUserRated: boolean;
        format: number;
        created: string;
        nameLocked: boolean;
        sortNameLocked: boolean;
        localizedNameLocked: boolean;
        wordCount: number;
        libraryId: number;
        libraryName: string;
        minHoursToRead: number;
        maxHoursToRead: number;
        avgHoursToRead: number;
        folderPath: string;
        lowestFolderPath: string;
        lastFolderScanned: string;
        dontMatch: boolean;
        isBlacklisted: boolean;
        coverImage: string;
        primaryColor: string;
        secondaryColor: string;
    }

    interface SerieMetadata {
        id: number;
        summary: string;
        genres: Tag[];
        tags: Tag[];
        writers: Contributor[];
        coverArtists: Contributor[];
        publishers: Contributor[];
        characters: Contributor[];
        pencillers: Contributor[];
        inkers: Contributor[];
        imprints: Contributor[];
        colorists: Contributor[];
        letterers: Contributor[];
        editors: Contributor[];
        translators: Contributor[];
        teams: Contributor[];
        locations: Contributor[];
        ageRating: number;
        releaseYear: number;
        language: string;
        maxCount: number;
        totalCount: number;
        publicationStatus: number;
        webLinks: string;
        languageLocked: boolean;
        summaryLocked: boolean;
        ageRatingLocked: boolean;
        publicationStatusLocked: boolean;
        genresLocked: boolean;
        tagsLocked: boolean;
        writerLocked: boolean;
        characterLocked: boolean;
        coloristLocked: boolean;
        editorLocked: boolean;
        inkerLocked: boolean;
        imprintLocked: boolean;
        lettererLocked: boolean;
        pencillerLocked: boolean;
        publisherLocked: boolean;
        translatorLocked: boolean;
        teamLocked: boolean;
        locationLocked: boolean;
        coverArtistLocked: boolean;
        releaseYearLocked: boolean;
        seriesId: number;
    }

    type SeriesStaff = Pick<
        SerieMetadata,
        | "writers"
        | "pencillers"
        | "coverArtists"
        | "inkers"
        | "colorists"
        | "letterers"
        | "editors"
        | "translators"
    >;

    // RelatedSeriesDto
    type RelatedSeries = Record<
        | "parent"
        | "prequels"
        | "sequels"
        | "sideStories"
        | "spinOffs"
        | "adaptations"
        | "alternativeVersions"
        | "alternativeSettings"
        | "editions"
        | "annuals"
        | "contains"
        | "characters"
        | "cameos"
        | "doujinshis"
        | "others",
        { id: number; name: string }[] | null | undefined
    >;

    // How Kavita opens a series for the user (UserReadingProfileDto, partial)
    interface ReadingProfile {
        readerMode: number;
    }

    // ChapterInfoDto, partial
    interface ChapterInfo {
        pageDimensions?: { width: number; height: number }[] | null;
    }

    interface LibraryResponse {
        id: number;
        name: string;
        lastScanned: string; // ISO date string
        type: number;
        coverImage: string;
        folderWatching: boolean;
        includeInDashboard: boolean;
        includeInRecommended: boolean;
        manageCollections: boolean;
        manageReadingLists: boolean;
        includeInSearch: boolean;
        allowScrobbling: boolean;
        folders: string[];
        collapseSeriesRelationships: boolean;
        libraryFileTypes: number[];
        excludePatterns: string[];
        allowMetadataMatching: boolean;
    }

    // A type and not an interface: Paperback wants plain JSON
    type Metadata = {
        offset?: number;
    };

    interface RecentlyUpdatedResponse {
        seriesName: string;
        seriesId: number;
        libraryId: number;
        libraryType: number;
        title: string;
        created: string;
        chapterId: number;
        volumeId: number;
        id: number;
        format: number;
    }

    interface FilterStatementDto {
        comparison: number;
        field: number;
        value: string;
    }
}
