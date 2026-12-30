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
    getUseAgeRatings,
    USE_AGE_RATINGS_KEY,
} from "../settings";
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

    private defaultLanguage = new State<string[]>(this, DEFAULT_LANGUAGE_KEY, [
        getDefaultLanguage(),
    ]);

    override getSections(): FormSectionElement[] {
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
                    subtitle: `${this.languageTitle()}, for the series without a language in Kavita`,
                    value: this.defaultLanguage.value,
                    options: LANGUAGE_OPTIONS,
                    minItemCount: 1,
                    maxItemCount: 1,
                    onValueChange: this.defaultLanguage.selector,
                }),
            ]),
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

    private languageTitle(): string {
        const id = this.defaultLanguage.value[0];
        return LANGUAGE_OPTIONS.find((o) => o.id === id)?.title ?? "English";
    }
}
