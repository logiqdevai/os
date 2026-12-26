import { useCallback, useEffect, useSyncExternalStore } from "react";
import { DEFAULT_FONT_FAMILY_ID, DEFAULT_FONT_SIZE, DEFAULT_MONO_FONT_FAMILY_ID, FontFamilyOptions, MonoFontFamilyOptions, getFontOption, type FontOption } from "@/config/constants/dropdowns/shared/font-family.options";

/** 01 §127 — mirrors the API enums `AppColorMode` / `AppTheme` (UserAppearance, per user per organization). */
export type ColorMode = "LIGHT" | "DARK" | "SYSTEM";
export type AppTheme = "DEFAULT" | "CYAN" | "AUBERGINE" | "OCEAN" | "FOREST" | "SUNSET" | "MONOCHROME" | "SOLARIZED" | "NORD" | "DRACULA";

export interface Appearance {
    color_mode: ColorMode;
    theme: AppTheme;
    /** #rrggbb custom primary color; null = the theme's own accent. */
    primary_color: string | null;
    /** Interface and monospace font ids (font-family.options) and the base font size in px. */
    font_family: string;
    mono_font_family: string;
    font_size: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
    color_mode: "SYSTEM",
    theme: "DEFAULT",
    primary_color: null,
    font_family: DEFAULT_FONT_FAMILY_ID,
    mono_font_family: DEFAULT_MONO_FONT_FAMILY_ID,
    font_size: DEFAULT_FONT_SIZE,
};

/** Last applied appearance on this device, read by the boot script in index.html so the first paint is already themed. */
const STORAGE_KEY = "appearance";
const listeners = new Set<() => void>();
let current: Appearance = load();

function load(): Appearance {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) } : DEFAULT_APPEARANCE;
    } catch {
        return DEFAULT_APPEARANCE;
    }
}

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
export const resolveMode = (mode: ColorMode): "light" | "dark" => (mode === "DARK" || (mode === "SYSTEM" && systemDark()) ? "dark" : "light");

function luminance(hex: string) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Text color that stays readable on a custom primary color. */
export const readableOn = (hex: string) => (luminance(hex) > 0.4 ? "#000000" : "#ffffff");

const HEX = /^#[0-9a-f]{6}$/i;

const loadedFonts = new Set<string>();
function ensureFont(font: FontOption) {
    if (!font.load || loadedFonts.has(font.id)) return;
    loadedFonts.add(font.id);
    font.load().catch(() => loadedFonts.delete(font.id));
}

/**
 * A primary color that wins over the person's own (e.g. the agency's brand color inside the client portal).
 * Set with `useBrandColorOverride`; null = the appearance decides.
 */
let brandOverride: string | null = null;

/** Write the appearance onto <html>: `dark` class, `data-theme`, and the custom primary color as inline tokens. */
function apply(a: Appearance) {
    const root = document.documentElement;
    const dark = resolveMode(a.color_mode) === "dark";
    root.classList.remove("light", "dark");
    root.classList.add(dark ? "dark" : "light");
    if (a.theme === "DEFAULT") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", a.theme.toLowerCase());
    const primary = brandOverride ?? a.primary_color;
    if (primary && HEX.test(primary)) {
        root.style.setProperty("--brand", primary);
        root.style.setProperty("--brand-foreground", readableOn(primary));
        if (a.theme === "DEFAULT") root.style.setProperty("--tint", dark ? "8%" : "6%");
        else root.style.removeProperty("--tint");
    } else {
        root.style.removeProperty("--brand");
        root.style.removeProperty("--brand-foreground");
        root.style.removeProperty("--tint");
    }
    const sans = getFontOption(FontFamilyOptions, a.font_family);
    const mono = getFontOption(MonoFontFamilyOptions, a.mono_font_family);
    ensureFont(sans);
    ensureFont(mono);
    root.style.setProperty("--font-sans", sans.stack);
    root.style.setProperty("--font-mono", mono.stack);
    // 14px is the design baseline and maps to the browser's default 16px root.
    root.style.fontSize = `${(16 * a.font_size) / DEFAULT_FONT_SIZE}px`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#07080a" : "#ffffff");
}

/** Apply and remember locally. Does not save to the account — see `useTheme().setAppearance`. */
export function applyAppearance(next: Appearance) {
    current = next;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
        /* storage blocked */
    }
    apply(next);
    listeners.forEach((l) => l());
}

type Saver = (patch: Partial<Appearance>) => void;
let saver: Saver | null = null;
/** The signed-in app registers how to save to the account (PATCH /auth/me/appearance); signed-out pages stay local. */
export function registerAppearanceSaver(fn: Saver | null) {
    saver = fn;
}

/** Appearance of the active organization: color mode, theme and primary color. Changes apply instantly and are saved to the account when signed in. */
export const useTheme = () => {
    const appearance = useSyncExternalStore(
        (cb) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        () => current,
        () => DEFAULT_APPEARANCE
    );

    useEffect(() => {
        if (appearance.color_mode !== "SYSTEM") return;
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        const onChange = () => apply(current);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
    }, [appearance.color_mode]);

    const resolved = resolveMode(appearance.color_mode);
    const setAppearance = useCallback((patch: Partial<Appearance>) => {
        applyAppearance({ ...current, ...patch });
        saver?.(patch);
    }, []);
    const toggleTheme = useCallback(() => setAppearance({ color_mode: resolveMode(current.color_mode) === "dark" ? "LIGHT" : "DARK" }), [setAppearance]);

    return { appearance, resolved, setAppearance, toggleTheme };
};

/**
 * While the calling component is mounted, use this #rrggbb color as the primary color whatever the person's own
 * appearance says (the client portal shows the agency's brand). Invalid or null leaves the appearance in charge.
 */
export function useBrandColorOverride(color: string | null | undefined) {
    useEffect(() => {
        brandOverride = color && HEX.test(color) ? color : null;
        apply(current);
        return () => {
            brandOverride = null;
            apply(current);
        };
    }, [color]);
}
