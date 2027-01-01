/** Plain text from markdown (for excerpts, word counts, search snippets and AI retrieval chunks). */
export function markdownToText(md: string | null | undefined): string {
    if (!md) return '';
    return md
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
        .replace(/\[\[([^\]]+)]]/g, '$1')
        .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
        .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
        .replace(/[*_~]{1,3}/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Markdown from a body that may be HTML (rich-text editors) or already Markdown: HTML headings become `#` headings so
 * heading-aware chunking keeps working, other tags are dropped. Markdown passes through unchanged.
 */
export function richTextToMarkdown(body: string | null | undefined): string {
    if (!body) return '';
    if (!/<\/?[a-z][\s\S]*?>/i.test(body)) return body;
    return body
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, text: string) => `\n\n${'#'.repeat(Number(level))} ${text.replace(/<[^>]+>/g, '').trim()}\n\n`)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|tr|blockquote|pre)>/gi, '\n\n')
        .replace(/<li[^>]*>/gi, '- ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
