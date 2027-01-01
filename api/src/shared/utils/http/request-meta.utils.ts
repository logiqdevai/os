import type { Request } from 'express';

type MetaRequest = Pick<Request, 'ip' | 'headers'>;

const userAgent = (req: MetaRequest) => (req.headers['user-agent'] as string | undefined) ?? null;

/** Caller details of a public (token) request. */
export const requestMeta = (req: MetaRequest) => ({ ip: req.ip ?? null, user_agent: userAgent(req) });

/** The same details under the column names of sessions and audit rows. */
export const sessionMeta = (req: MetaRequest) => ({ ip_address: req.ip ?? null, user_agent: userAgent(req) });
