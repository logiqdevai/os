import { AppColorMode, AppTheme } from 'generated/prisma';

export interface AppearanceDto {
    color_mode?: AppColorMode;
    theme?: AppTheme;
    /** #rrggbb; null resets to the theme color. */
    primary_color?: string | null;
    font_family?: string;
    mono_font_family?: string;
    font_size?: number;
}
