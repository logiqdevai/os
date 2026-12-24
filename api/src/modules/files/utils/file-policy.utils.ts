import { DocumentPreviewKind } from 'generated/prisma';

/** Extensions that are never accepted, whatever the organization settings say (17 §5). */
export const ALWAYS_BLOCKED_EXTENSIONS = ['exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'vbs', 'vbe', 'ps1', 'jar', 'dll', 'cpl', 'hta', 'reg', 'lnk'];

/** Hard request cap for multipart uploads; the organization limit (DocumentSettings.max_file_size_bytes) applies on top. */
export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

export const extensionOf = (filename: string) => {
    const i = filename.lastIndexOf('.');
    return i > 0 ? filename.slice(i + 1).toLowerCase() : '';
};

/** `image/*` style wildcard match. */
export const mimeMatches = (mime: string, pattern: string) => {
    const p = pattern.trim().toLowerCase();
    if (!p) return false;
    if (p.endsWith('/*')) return mime.toLowerCase().startsWith(p.slice(0, -1));
    return mime.toLowerCase() === p;
};

/** Windows PE / ELF executables by magic bytes (renamed binaries). */
export const looksExecutable = (buf: Buffer) =>
    (buf.length > 2 && buf[0] === 0x4d && buf[1] === 0x5a) || (buf.length > 4 && buf[0] === 0x7f && buf.toString('ascii', 1, 4) === 'ELF');

/** Extensions whose content a browser executes (HTML, SVG, XML, scripts). Never served inline. */
const ACTIVE_CONTENT_EXTENSIONS = new Set(['html', 'htm', 'xhtml', 'shtml', 'svg', 'svgz', 'xml', 'xsl', 'xslt', 'js', 'mjs']);

/** Declared types the magic bytes can confirm. A file that claims one of these must really be one. */
const MAGIC: { mime: string; test: (b: Buffer) => boolean }[] = [
    { mime: 'image/png', test: (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47 },
    { mime: 'image/jpeg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { mime: 'image/gif', test: (b) => b.length > 6 && b.toString('ascii', 0, 4) === 'GIF8' },
    { mime: 'image/webp', test: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
    { mime: 'application/pdf', test: (b) => b.length > 5 && b.toString('ascii', 0, 5) === '%PDF-' },
];

/** HTML / SVG / script markup near the start of the file. */
const looksLikeMarkup = (buf: Buffer) => /<\s*(!doctype\s+html|html|head|body|script|svg|iframe|object|embed)\b|<\?xml/i.test(buf.subarray(0, 2048).toString('latin1'));

/** Declared types a browser renders as media / documents (a disguised HTML file must not pass as one of these). */
const isRenderedMediaType = (mime: string) => {
    const m = mime.toLowerCase();
    return (m.startsWith('image/') && m !== 'image/svg+xml') || m === 'application/pdf' || m.startsWith('video/') || m.startsWith('audio/');
};

/**
 * Extension vs content check (the client MIME type is not trusted): a file that claims to be an image, PDF, video or
 * audio must not carry an HTML/SVG/script extension or markup content, and PNG/JPEG/GIF/WebP/PDF must match their
 * magic bytes. Returns a reason code, or null when the file is consistent.
 */
export function contentMismatch(filename: string, mime: string, buf: Buffer): string | null {
    const m = (mime || '').toLowerCase();
    if (!isRenderedMediaType(m)) return null;
    if (ACTIVE_CONTENT_EXTENSIONS.has(extensionOf(filename))) return 'extension_mismatch';
    const magic = MAGIC.find((s) => s.mime === m || (m === 'image/jpg' && s.mime === 'image/jpeg'));
    if (magic && !magic.test(buf)) return 'content_mismatch';
    if (!magic && looksLikeMarkup(buf)) return 'content_mismatch';
    return null;
}

/** Raster images, PDF, video and audio may be shown inline; anything else is downloaded or shown as plain text. */
const INLINE_SAFE = /^(image\/(png|jpe?g|gif|webp|avif|bmp)|application\/pdf|video\/[\w.+-]+|audio\/[\w.+-]+)$/i;
const TEXT_LIKE = /^(text\/[\w.+-]+|application\/(json|xml|x-yaml|yaml|markdown|javascript|xhtml\+xml)|image\/svg\+xml)$/i;

/**
 * Response type and disposition for stored user files. HTML, SVG, XML and scripts are never rendered from our origin:
 * inline requests for text-like files are served as `text/plain`, everything else that is not a safe media type is
 * forced to `attachment`.
 */
export function safeServeAs(mime: string | null | undefined, disposition: 'inline' | 'attachment'): { type: string; disposition: 'inline' | 'attachment' } {
    const m = (mime || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    if (disposition === 'attachment') return { type: TEXT_LIKE.test(m) ? 'application/octet-stream' : m, disposition };
    if (INLINE_SAFE.test(m)) return { type: m, disposition: 'inline' };
    if (TEXT_LIKE.test(m)) return { type: 'text/plain; charset=utf-8', disposition: 'inline' };
    return { type: 'application/octet-stream', disposition: 'attachment' };
}

/** Safe file name for storage keys and Content-Disposition. */
export const safeFilename = (name: string) =>
    name.normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').replace(/^\.+/, '').slice(-120) || 'file';

/** Inline preview kind for a mime type (null = download only). */
export function previewKindFor(mime: string): DocumentPreviewKind | null {
    const m = mime.toLowerCase();
    if (m.startsWith('image/') && m !== 'image/svg+xml') return DocumentPreviewKind.IMAGE;
    if (m === 'application/pdf') return DocumentPreviewKind.PDF;
    if (m.startsWith('video/')) return DocumentPreviewKind.VIDEO;
    if (m.startsWith('audio/')) return DocumentPreviewKind.AUDIO;
    if (m.startsWith('text/') || ['application/json', 'application/xml', 'application/x-yaml'].includes(m)) return DocumentPreviewKind.TEXT;
    return null;
}

export type FileTypeGroup = 'image' | 'pdf' | 'document' | 'spreadsheet' | 'presentation' | 'video' | 'audio' | 'archive' | 'text' | 'other';

/** Coarse type group used by filters and storage usage. */
export function typeGroupOf(mime: string | null | undefined): FileTypeGroup {
    const m = (mime ?? '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m === 'application/pdf') return 'pdf';
    if (m.startsWith('video/')) return 'video';
    if (m.startsWith('audio/')) return 'audio';
    if (m.includes('spreadsheet') || m.includes('excel') || m === 'text/csv') return 'spreadsheet';
    if (m.includes('presentation') || m.includes('powerpoint')) return 'presentation';
    if (m.includes('word') || m.includes('opendocument.text') || m === 'application/rtf') return 'document';
    if (m.includes('zip') || m.includes('compressed') || m.includes('tar') || m.includes('rar')) return 'archive';
    if (m.startsWith('text/') || m === 'application/json') return 'text';
    return 'other';
}

/** Mime prefixes per type group, for list filters. */
export const TYPE_GROUP_MIME: Record<Exclude<FileTypeGroup, 'other'>, string[]> = {
    image: ['image/'],
    pdf: ['application/pdf'],
    video: ['video/'],
    audio: ['audio/'],
    spreadsheet: ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml', 'text/csv', 'application/vnd.oasis.opendocument.spreadsheet'],
    presentation: ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml'],
    document: ['application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml', 'application/rtf', 'application/vnd.oasis.opendocument.text'],
    archive: ['application/zip', 'application/x-zip', 'application/x-7z', 'application/x-tar', 'application/gzip', 'application/x-rar'],
    text: ['text/plain', 'text/markdown', 'application/json'],
};
