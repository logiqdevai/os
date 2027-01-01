export class FigmaUrlError extends Error {
    readonly code = 'figma_url_invalid';
}

/** The export target (page / layer) does not exist or draws nothing — a caller error, not an engine failure. */
export class EngineTargetError extends Error { }

/** A Figma API failure with a readable message (the token never appears in it). */
export class FigmaApiError extends Error {
    constructor(readonly status: number, message: string, readonly code: string) {
        super(message);
    }
}
