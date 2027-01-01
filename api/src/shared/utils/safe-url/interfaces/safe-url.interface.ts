import { RequestInit as UndiciRequestInit } from 'undici';

export type SafeFetchInit = Omit<UndiciRequestInit, 'dispatcher' | 'redirect'> & {
    /** Follow up to 3 redirects (each hop re-checked). Default false: a 3xx is returned as is. */
    followRedirects?: boolean;
    /** Abort after this many ms (default 15 s) unless a `signal` is given. */
    timeoutMs?: number;
};
