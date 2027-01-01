export class ActionError extends Error {
    constructor(readonly code: string, message: string, readonly retryable = false) {
        super(message);
    }
}
