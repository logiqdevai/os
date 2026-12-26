/**
 * Language instruction for AI-written replies (13 §3). Never left to the model's guess: an explicit language
 * (conversation, then contact) wins; otherwise the customer's own messages decide; without any customer text the
 * organization's default language is used.
 */
export function replyLanguageInstruction(input: { conversationLanguage?: string | null; contactLanguage?: string | null; orgLanguage?: string | null; hasCustomerText: boolean }) {
    const explicit = input.conversationLanguage || input.contactLanguage;
    const fallback = input.orgLanguage || 'en';
    if (explicit) return `Write the reply in ${languageName(explicit)}.`;
    if (input.hasCustomerText) return `Write the reply in the language of the customer's messages (not the agent's or internal notes). If that is unclear, write in ${languageName(fallback)}.`;
    return `Write the reply in ${languageName(fallback)}.`;
}

/** "el" → "Greek (el)"; unknown codes are passed through. */
export function languageName(code: string) {
    try {
        const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
        return name && name !== code ? `${name} (${code})` : code;
    } catch {
        return code;
    }
}
