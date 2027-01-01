export const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** The whole string is a UUID. */
export const UUID_REGEX = new RegExp(`^${UUID_PATTERN}$`, 'i');

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID_REGEX.test(value);
