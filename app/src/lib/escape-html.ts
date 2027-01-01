/** Escapes text placed between HTML tags. Not for attribute values: quotes stay as they are. */
export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
