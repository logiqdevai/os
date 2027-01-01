import { Prisma } from 'generated/prisma';

/** A unique constraint was violated (Prisma P2002). */
export const isUniqueViolation = (error: unknown): error is Prisma.PrismaClientKnownRequestError =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
