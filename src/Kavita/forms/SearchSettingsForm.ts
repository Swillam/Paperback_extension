import {
    Form,
    FormSectionElement,
    Section,
    SelectRow,
    StepperRow,
    ToggleRow,
} from "@paperback/types";
import {
    DEFAULT_LANGUAGE_KEY,
    getDefaultLanguage,
    getKavitaEnableRecursiveSearch,
    getKavitaPageSizeNumber,
    getShowRatingIcons,
    getShowStatusIcons,
    getUseAgeRatings,
    SHOW_RATING_ICONS_KEY,
    SHOW_STATUS_ICONS_KEY,
    USE_AGE_RATINGS_KEY,
} from "../settings";
import { RATING_ICON_LEGEND, STATUS_ICON_LEGEND } from "../utils/icons";
import { LANGUAGE_OPTIONS } from "../utils/language";
import { MAX_PAGE_SIZE } from "../utils/numbers";
import { State } from "../utils/StateUtil";

export class SearchSettingsForm extends Form {
    private pageSize = new State<number>(
        this,
        "kavita_page_size",
        getKavitaPageSizeNumber(),
    );
    private enableRecursiveSearch = new State<boolean>(
        this,
        "kavita_enable_recursive_search",
        getKavitaEnableRecursiveSearch(),
    );
    private useAgeRatings = new State<boolean>(
        this,
        USE_AGE_RATINGS_KEY,
        getUseAgeRatings(),
        () => Application.invalidateDiscoverSections(),
    );

    private showStatusIcons = new State<boolean>(
        this,
        SHOW_STATUS_ICONS_KEY,
        getShowStatusIcons(),
        () => Application.invalidateDiscoverSections(),
    );
    private showRatingIcons = new State<boolean>(
        this,
        SHOW_RATING_ICONS_KEY,
        getShowRatingIcons(),
        () => Application.invalidateDiscoverSections(),
    );

    private defaultLanguage = new State<string[]>(this, DEFAULT_LANGUAGE_KEY, [
        getDefaultLanguage(),
    ]);

    override getSections(): FormSectionElement<unknown>[] {
        return [
            Section("lists", [
                StepperRow("pageSize", {
                    title: "Page Size",
                    subtitle: `${this.pageSize.value} items per page in Discover and search`,
                    value: this.pageSize.value,
                    minValue: 10,
                    maxValue: MAX_PAGE_SIZE,
                    stepValue: 10,
                    loopOver: false,
                    onValueChange: this.pageSize.selector,
                }),
                ToggleRow("useAgeRatings", {
                    title: "Use Kavita Age Ratings",
                    subtitle:
                        "Marks the series as mature or adult, so Paperback applies its content settings to them. When off, everything is shown as suitable for everyone.",
                    value: this.useAgeRatings.value,
                    onValueChange: this.useAgeRatings.selector,
                }),
                SelectRow("defaultLanguage", {
                    title: "Default Chapter Language",
                    subtitle: "For the series without a language in Kavita",
                    value: this.defaultLanguage.value,
                    layout: "list",
                    items: LANGUAGE_OPTIONS,
                    minItemCount: 1,
                    maxItemCount: 1,
                    onValueChange: this.defaultLanguage.selector,
                }),
            ]),
            Section(
                {
                    id: "icons",
                    footer: "Shown with the titles in Discover and search. A series without an age rating in Kavita has no rating icon.",
                },
                [
                    ToggleRow("showStatusIcons", {
                        title: "Show Status Icons",
                        subtitle: STATUS_ICON_LEGEND,
                        value: this.showStatusIcons.value,
                        onValueChange: this.showStatusIcons.selector,
                    }),
                    ToggleRow("showRatingIcons", {
                        title: "Show Rating Icons",
                        subtitle: RATING_ICON_LEGEND,
                        value: this.showRatingIcons.value,
                        onValueChange: this.showRatingIcons.selector,
                    }),
                ],
            ),
            Section("search", [
                ToggleRow("enableRecursiveSearch", {
                    title: "Enable Recursive Search",
                    subtitle:
                        "Also finds series through the tags and people matching the title you type.",
                    value: this.enableRecursiveSearch.value,
                    onValueChange: this.enableRecursiveSearch.selector,
                }),
            ]),
        ];
    }
}
