/** The browser's IANA timezone (saved on sign-up / organization creation and used as the form default). */
export const getBrowserTimezone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};
