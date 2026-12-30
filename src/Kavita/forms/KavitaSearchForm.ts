import {
    AdvancedSearchForm,
    closureSelector,
    FormSectionElement,
    InputRow,
    Section,
    SelectSection,
    TagSection,
    TriStateSelectRow,
} from "@paperback/types";
import { PERSON_SEARCH_ID } from "../utils/extras";
import {
    PUBLICATION_STATUS_OPTIONS,
    READ_STATE_OPTIONS,
    TAG_GROUP_FIELDS,
    type KavitaSearchMetadata,
    type TagChoices,
} from "../utils/filters";

interface Option {
    id: string;
    title: string;
}

const OPERATORS: Option[] = [
    { id: "AND", title: "AND" },
    { id: "OR", title: "OR" },
];

const TAG_TITLES: Record<string, string> = {
    genres: "Genres",
    people: "People",
    tags: "Tags",
};

// SelectSection refuses a value that is not offered (a library deleted since)
function known(value: string[] | undefined, options: Option[]): string[] {
    return (value ?? [])
        .filter((id) => options.some((option) => option.id === id))
        .slice(0, 1);
}

/**
 * Search filters: library, status, read state, genres, people and tags.
 * Works on a copy of the choices, so Cancel leaves the search untouched.
 */
export class KavitaSearchForm extends AdvancedSearchForm {
    private library: string[];
    private status: string[];
    private readState: string[];
    private person: string;
    private includeOperator: string[];
    private excludeOperator: string[];
    private tags: Record<string, TagChoices>;

    constructor(
        metadata: KavitaSearchMetadata,
        private libraries: Option[],
        private tagSections: TagSection[],
    ) {
        super();
        this.library = known(metadata.library, libraries);
        this.status = known(metadata.status, PUBLICATION_STATUS_OPTIONS);
        this.readState = known(metadata.readState, READ_STATE_OPTIONS);
        this.person = metadata.person ?? "";
        this.includeOperator = [
            known(metadata.includeOperator, OPERATORS)[0] ?? "AND",
        ];
        this.excludeOperator = [
            known(metadata.excludeOperator, OPERATORS)[0] ?? "OR",
        ];
        this.tags = Object.fromEntries(
            Object.keys(TAG_GROUP_FIELDS).map((group) => [
                group,
                { ...metadata.tags?.[group] },
            ]),
        );
    }

    override getSearchQueryMetadata(): KavitaSearchMetadata {
        return {
            library: this.library,
            status: this.status,
            readState: this.readState,
            person: this.person,
            includeOperator: this.includeOperator,
            excludeOperator: this.excludeOperator,
            tags: this.tags,
        };
    }

    override getSections(): FormSectionElement<unknown>[] {
        return [
            this.choice("library", "Library", this.library, this.libraries),
            this.choice(
                "status",
                "Publication Status",
                this.status,
                PUBLICATION_STATUS_OPTIONS,
            ),
            this.choice(
                "readState",
                "Read State",
                this.readState,
                READ_STATE_OPTIONS,
            ),
            // Filled in by Paperback when a person is tapped on a title page
            Section({ id: "staff", header: "Author or Artist" }, [
                InputRow(PERSON_SEARCH_ID, {
                    title: "Name",
                    value: this.person,
                    onValueChange: closureSelector(
                        this,
                        PERSON_SEARCH_ID,
                        (value: string): Promise<void> => {
                            this.person = value;
                            return Promise.resolve();
                        },
                    ),
                }),
            ]),
            Section(
                { id: "tags", header: "Genres, People and Tags" },
                this.tagSections.map((section) => this.tagRow(section)),
            ),
            this.choice(
                "includeOperator",
                "Include Operator",
                this.includeOperator,
                OPERATORS,
                1,
            ),
            this.choice(
                "excludeOperator",
                "Exclude Operator",
                this.excludeOperator,
                OPERATORS,
                1,
            ),
        ];
    }

    // One option at most, none meaning "any". SelectSection changes `value`
    private choice(
        id: string,
        header: string,
        value: string[],
        items: Option[],
        minItemCount = 0,
    ): FormSectionElement<unknown> {
        return SelectSection(this, {
            id,
            header,
            layout: "flow",
            value,
            items,
            minItemCount,
            maxItemCount: 1,
        });
    }

    private tagRow({ id, tags }: TagSection) {
        const choices = this.tags[id] ?? {};
        const count = (state: string) =>
            Object.values(choices).filter((choice) => choice === state).length;

        return TriStateSelectRow(`tags-${id}`, {
            title: TAG_TITLES[id] ?? id,
            subtitle: `${count("included")} included, ${count("excluded")} excluded`,
            layout: "list",
            value: choices,
            items: tags.map((tag) => ({ id: tag.id, title: tag.title })),
            allowExclusion: true,
            allowEmptySelection: true,
            onValueChange: closureSelector(
                this,
                `tags-${id}`,
                (value: TagChoices): Promise<void> => {
                    this.tags[id] = value;
                    this.reloadForm();
                    return Promise.resolve();
                },
            ),
        });
    }
}
