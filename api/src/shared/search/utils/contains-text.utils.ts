/** Case-insensitive Prisma text filter for global search. */
export const containsText = (q: string) => ({ contains: q, mode: 'insensitive' as const });
