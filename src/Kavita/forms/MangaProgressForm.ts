import {
    Chapter,
    Form,
    FormItemElement,
    FormSectionElement,
    LabelRow,
    Section,
    SelectRow,
    SourceManga,
} from "@paperback/types";
import { getKavitaUrl } from "../settings";
import type { ReadingStatus } from "../utils/chapters";
import { sendChecked } from "../utils/CommonUtils";

// "In progress" is only offered when it is the current status: Kavita works it
// out from the pages read, there is nothing to send for it
const STATUS_LABELS: Record<ReadingStatus, string> = {
    unread: "Unread",
    reading: "In progress",
    read: "Read",
};

/**
 * Form for viewing and managing manga reading progress
 * Allows changing reading status, rating, and viewing chapters
 */
export class MangaProgressForm extends Form {
    private currentStatus: ReadingStatus;

    constructor(
        private sourceManga: SourceManga,
        // Status in Kavita when the form was opened
        private initialStatus: ReadingStatus,
        private readChapterIds: Set<string>,
        private chapters: Chapter[],
        // Called once the progress was written, so cached chapters can be refreshed
        private onSubmitted: () => void = () => undefined,
    ) {
        super();
        this.currentStatus = initialStatus;
    }

    // Shows the Submit and Cancel buttons: without them Paperback never calls
    // formDidSubmit, and the chosen status was not sent
    override readonly requiresExplicitSubmission = true;

    /**
     * Helper to determine if text will be too long for UI layout
     */
    private isTextTooLong(title: string, value: string): boolean {
        const getVisualLength = (text: string): number => {
            let length = 0;
            for (const char of text) {
                if (/[wmWM]/.test(char)) {
                    length += 1.5;
                } else if (/[iltfjrI!.,']/.test(char)) {
                    length += 0.5;
                } else {
                    length += 1;
                }
            }
            return length;
        };

        return getVisualLength(title) + getVisualLength(value) + 2 > 45;
    }

    // Gives Application.Selector the concrete type instead of the polymorphic `this`
    private static asSelf(form: MangaProgressForm): MangaProgressForm {
        return form;
    }

    getSections(): FormSectionElement<unknown>[] {
        const tagRows: FormItemElement<unknown>[] = [];
        if (this.sourceManga.mangaInfo.tagGroups?.length) {
            for (const tagGroup of this.sourceManga.mangaInfo.tagGroups) {
                if (tagGroup.tags.length) {
                    tagRows.push(
                        LabelRow(`tag_group_${tagGroup.id}`, {
                            title: tagGroup.title,
                            subtitle: tagGroup.tags
                                .map((tag) => tag.title)
                                .join(", "),
                        }),
                    );
                }
            }
        }

        const sections: FormSectionElement<unknown>[] = [
            Section("manga_info", [
                this.isTextTooLong(
                    "Title",
                    this.sourceManga.mangaInfo.primaryTitle,
                )
                    ? LabelRow("title", {
                          title: "Title",
                          subtitle: this.sourceManga.mangaInfo.primaryTitle,
                      })
                    : LabelRow("title", {
                          title: "Title",
                          value: this.sourceManga.mangaInfo.primaryTitle,
                      }),
                this.isTextTooLong(
                    "Author",
                    this.sourceManga.mangaInfo.author || "Unknown",
                )
                    ? LabelRow("author", {
                          title: "Author",
                          subtitle:
                              this.sourceManga.mangaInfo.author || "Unknown",
                      })
                    : LabelRow("author", {
                          title: "Author",
                          value: this.sourceManga.mangaInfo.author || "Unknown",
                      }),
                ...(this.sourceManga.mangaInfo.artist
                    ? [
                          LabelRow("artist", {
                              title: "Artist",
                              value: this.sourceManga.mangaInfo.artist,
                          }),
                      ]
                    : []),
                LabelRow("status", {
                    title: "Status",
                    value: this.sourceManga.mangaInfo.status || "Unknown",
                }),
                ...(this.sourceManga.mangaInfo.rating !== undefined
                    ? [
                          LabelRow("rating", {
                              title: "Rating",
                              value: `${(this.sourceManga.mangaInfo.rating * 100).toFixed(0)}%`,
                          }),
                      ]
                    : []),
                LabelRow("content_rating", {
                    title: "Content Rating",
                    value: this.sourceManga.mangaInfo.contentRating,
                }),
                ...tagRows,
            ]),
        ];

        if (this.sourceManga.mangaInfo.secondaryTitles?.length) {
            sections.push(
                Section("alternative_titles", [
                    LabelRow("alt_titles", {
                        title: "Alternative Titles",
                        subtitle:
                            this.sourceManga.mangaInfo.secondaryTitles.join(
                                "| ",
                            ),
                    }),
                ]),
            );
        }

        sections.push(
            Section("synopsis", [
                LabelRow("synopsis", {
                    title: "Synopsis",
                    subtitle:
                        this.sourceManga.mangaInfo.synopsis ||
                        "No synopsis available",
                }),
            ]),
        );

        sections.push(
            Section("reading_status", [
                LabelRow("current_status", {
                    title: "Current Status",
                    value: STATUS_LABELS[this.initialStatus],
                }),
                SelectRow("reading_status", {
                    title: "Change Status",
                    subtitle: STATUS_LABELS[this.currentStatus],
                    value: [this.currentStatus],
                    layout: "list",
                    items: this.statusOptions(),
                    minItemCount: 1,
                    maxItemCount: 1,
                    onValueChange: Application.Selector(
                        MangaProgressForm.asSelf(this),
                        "handleStatusChange",
                    ),
                }),
            ]),
        );

        const totalChapters =
            (this.sourceManga.chapterCount ?? 0) > 0
                ? this.sourceManga.chapterCount
                : this.chapters.length;

        let unreadChapters = this.sourceManga.unreadChapterCount || 0;
        if (unreadChapters === 0) {
            unreadChapters = this.chapters.filter(
                (chapter) => !this.readChapterIds.has(chapter.chapterId),
            ).length;
        }

        let newChapters = this.sourceManga.newChapterCount || 0;
        if (newChapters === 0) {
            newChapters = this.chapters.filter(
                (chapter) => !this.readChapterIds.has(chapter.chapterId),
            ).length;
        }

        sections.push(
            Section("chapter_stats", [
                LabelRow("total_chapters", {
                    title: "Total Chapters",
                    value: `${totalChapters}`,
                }),
                LabelRow("unread_chapters", {
                    title: "Unread Chapters",
                    value: `${unreadChapters}`,
                }),
                LabelRow("new_chapters", {
                    title: "New Chapters",
                    value: `${newChapters}`,
                }),
            ]),
        );

        if (this.chapters && this.chapters.length > 0) {
            const chapterItems: FormItemElement<unknown>[] = [];

            chapterItems.push(
                LabelRow("chapter_list_header", {
                    title: "Chapter List",
                    subtitle: `${this.chapters.length} chapters available - Read chapters are marked with ✓`,
                }),
            );

            for (const chapter of this.chapters) {
                const isRead = this.readChapterIds.has(chapter.chapterId);
                const readMark = isRead ? "✓ " : "";

                let chapterTitle = `${readMark}`;

                if (chapter.volume) {
                    chapterTitle += `Vol ${chapter.volume} `;
                }

                chapterTitle += `Ch ${chapter.chapNum}`;

                if (chapter.title) {
                    chapterTitle += `: ${chapter.title}`;
                }

                chapterItems.push(
                    LabelRow(`chapter_${chapter.chapterId}`, {
                        title: chapterTitle,
                        subtitle: `${chapter.version || ""}`,
                    }),
                );
            }

            sections.push(Section("chapter_list", chapterItems));
        } else if (this.chapters.length === 0) {
            sections.push(
                Section("chapter_list", [
                    LabelRow("no_chapters", {
                        title: "No chapters available",
                        subtitle: "No chapters were found for this manga",
                    }),
                ]),
            );
        }

        return sections;
    }

    /**
     * Handles updating the user's reading status for the manga
     */
    async handleStatusChange(value: string[]): Promise<void> {
        if (value.length === 0) return;

        const newStatus = this.statusOptions().find(
            (option) => option.id === value[0],
        )?.id;
        if (newStatus === undefined || newStatus === this.currentStatus) return;

        this.currentStatus = newStatus;
        this.reloadForm();
    }

    private statusOptions(): { id: ReadingStatus; title: string }[] {
        const ids: ReadingStatus[] =
            this.initialStatus === "reading"
                ? ["reading", "unread", "read"]
                : ["unread", "read"];
        return ids.map((id) => ({ id, title: STATUS_LABELS[id] }));
    }

    /**
     * Submits changes to reading status to Kavita
     */
    async formDidSubmit(): Promise<void> {
        // Nothing was changed: marking the series again could only lose progress
        if (
            this.currentStatus === this.initialStatus ||
            this.currentStatus === "reading"
        ) {
            return;
        }

        const action =
            this.currentStatus === "read" ? "mark-read" : "mark-unread";
        try {
            await sendChecked({
                url: `${getKavitaUrl()}/Reader/${action}`,
                body: JSON.stringify({ seriesId: this.sourceManga.mangaId }),
                method: "POST",
            });
            this.onSubmitted();
        } catch (error) {
            console.log(`Error updating manga progress: ${String(error)}`);
            throw new Error(
                `Failed to update manga progress: ${String(error)}`,
                { cause: error },
            );
        }
    }
}
