/** Thrown when Composio or the provider behind it answers with an error; `status` is the provider's HTTP status when known. */
export class ComposioError extends Error {
    constructor(message: string, readonly status: number | null, readonly code: string | null = null, readonly details: unknown = null) {
        super(message);
    }
}
