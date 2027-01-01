import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** The non-empty strings of a list. */
export const compactStrings = (values: (string | null | undefined | false)[]) => values.filter(Boolean) as string[];

/** Same content, compared as JSON. */
export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
