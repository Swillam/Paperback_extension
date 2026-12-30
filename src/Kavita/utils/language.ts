export const FALLBACK_LANGUAGE = "en";

/**
 * Languages offered for the series Kavita knows no language of
 */
export const LANGUAGE_OPTIONS: { id: string; title: string }[] = [
    { id: "en", title: "English" },
    { id: "fr", title: "French" },
    { id: "de", title: "German" },
    { id: "es", title: "Spanish" },
    { id: "it", title: "Italian" },
    { id: "pt", title: "Portuguese" },
    { id: "pt-BR", title: "Portuguese (Brazil)" },
    { id: "nl", title: "Dutch" },
    { id: "pl", title: "Polish" },
    { id: "ru", title: "Russian" },
    { id: "tr", title: "Turkish" },
    { id: "ar", title: "Arabic" },
    { id: "id", title: "Indonesian" },
    { id: "vi", title: "Vietnamese" },
    { id: "th", title: "Thai" },
    { id: "ja", title: "Japanese" },
    { id: "ko", title: "Korean" },
    { id: "zh", title: "Chinese" },
];

/**
 * Language code without a region that says nothing more ("fr-FR" is "fr", but
 * "pt-BR" stays), undefined when there is none.
 */
export function normalizeLanguage(
    code: string | null | undefined,
): string | undefined {
    const trimmed = code?.trim();
    if (!trimmed) return undefined;

    const [language, region] = trimmed.split("-");
    return language && region?.toLowerCase() === language.toLowerCase()
        ? language.toLowerCase()
        : trimmed;
}
