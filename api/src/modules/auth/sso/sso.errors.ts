export class SsoProtocolError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
    }
}

/** A sign-in that cannot continue: shown on the sign-in page by its code (messages are plain words, no secrets). */
export class SsoSignInError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
    }
}
