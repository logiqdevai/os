import { createHash, timingSafeEqual } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { ConfigService } from '@nestjs/config';

/** Constant-time string comparison (hashing first gives equal-length buffers). */
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** Basic auth in front of Bull Board. Without BULL_BOARD_USER / BULL_BOARD_PASSWORD the board stays closed. */
export function bullBoardAuthMiddleware(configService: ConfigService) {
    return (req: Request, res: Response, next: NextFunction) => {
        const adminUser = configService.get<string>('BULL_BOARD_USER');
        const adminPass = configService.get<string>('BULL_BOARD_PASSWORD');

        if (!adminUser || !adminPass) {
            return res.status(503).send('Bull Board is not configured');
        }

        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Basic ')) {
            res.setHeader('WWW-Authenticate', 'Basic realm="Bull Board Admin"');
            return res.status(401).send('Authentication required');
        }

        const credentials = Buffer.from(authHeader.slice(6), 'base64').toString();
        const sep = credentials.indexOf(':');
        const user = sep >= 0 ? credentials.slice(0, sep) : credentials;
        const password = sep >= 0 ? credentials.slice(sep + 1) : '';

        // Evaluate both comparisons so timing does not reveal which part was wrong.
        const userOk = same(user, adminUser);
        const passOk = same(password, adminPass);
        if (userOk && passOk) return next();

        res.setHeader('WWW-Authenticate', 'Basic realm="Bull Board Admin"');
        return res.status(401).send('Invalid credentials');
    };
}
