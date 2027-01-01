import { createHash, randomInt } from 'crypto';

/** SHA-256 as hex. Tokens and codes are stored only in this form. */
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Six-digit one-time code for email and SMS verification. */
export const newVerificationCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
