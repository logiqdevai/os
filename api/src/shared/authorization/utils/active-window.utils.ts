export const activeWindow = () => {
    const now = new Date();
    return { revoked_at: null, valid_from: { lte: now }, OR: [{ valid_until: null }, { valid_until: { gt: now } }] };
};
