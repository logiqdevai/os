import { ApiProperty } from '@nestjs/swagger';
import { AccountDeletionReason, AppColorMode, AppTheme } from 'generated/prisma';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { APPEARANCE_FONT_SIZE, FONT_FAMILY_IDS, MONO_FONT_FAMILY_IDS } from '../services/account-appearance.service';
import { APP_FAVORITES_MAX, NAV_FAVORITES_MAX } from '../services/account-preferences.service';

export class UpdateAppearanceDto {
    @ApiProperty({ enum: AppColorMode, required: false, description: 'Light, dark, or follow the operating system (`SYSTEM`, the default).' }) @IsOptional() @IsEnum(AppColorMode) color_mode?: AppColorMode;
    @ApiProperty({ enum: AppTheme, required: false, description: 'Color theme of the app in this organization.' }) @IsOptional() @IsEnum(AppTheme) theme?: AppTheme;
    /** #rrggbb custom primary color; null resets to the theme color. */
    @ApiProperty({ required: false, nullable: true, example: '#0891b2', description: 'Custom primary color as `#rrggbb` (stored lowercase). Send `null` to go back to the theme color.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'Use a hex color like #0891b2' }) primary_color?: string | null;
    @ApiProperty({ required: false, enum: FONT_FAMILY_IDS, example: 'inter', description: 'Interface font. Default `inter`.' }) @IsOptional() @IsIn(FONT_FAMILY_IDS) font_family?: string;
    @ApiProperty({ required: false, enum: MONO_FONT_FAMILY_IDS, example: 'jetbrains-mono', description: 'Monospace font for code and numbers. Default `jetbrains-mono`.' }) @IsOptional() @IsIn(MONO_FONT_FAMILY_IDS) mono_font_family?: string;
    @ApiProperty({ required: false, minimum: APPEARANCE_FONT_SIZE.min, maximum: APPEARANCE_FONT_SIZE.max, example: 14, description: `Base font size in pixels, ${APPEARANCE_FONT_SIZE.min}–${APPEARANCE_FONT_SIZE.max}. Default 14.` }) @IsOptional() @IsInt() @Min(APPEARANCE_FONT_SIZE.min) @Max(APPEARANCE_FONT_SIZE.max) font_size?: number;
}

export class DeleteAccountDto {
    @ApiProperty({ enum: AccountDeletionReason, isArray: true, example: ['NOT_USING_ANYMORE', 'OTHER'], description: 'Why you are leaving: one or more reasons. With `OTHER`, also send `other_reason`.' })
    @IsArray() @ArrayMinSize(1, { message: 'Pick at least one reason' }) @ArrayMaxSize(9) @IsEnum(AccountDeletionReason, { each: true })
    reasons!: AccountDeletionReason[];

    @ApiProperty({ required: false, nullable: true, maxLength: 1000, example: 'We merged with another company.', description: 'Free text of the `OTHER` reason (required with it).' })
    @IsOptional() @IsString() @MaxLength(1000)
    other_reason?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Your current password. Required when the account has one (accounts that only sign in with SSO have none).' })
    @IsOptional() @IsString() @MaxLength(200)
    password?: string | null;

    @ApiProperty({ example: 'ana@example.com', description: 'Your email address, typed again to confirm.' })
    @IsEmail()
    confirm_email!: string;
}

export class UpdatePreferencesDto {
    /** Ordered in-app paths of sidebar favorites; replaces the whole list. */
    @ApiProperty({ required: false, type: [String], example: ['/crm/deals', '/tasks/my'], description: 'Ordered in-app paths pinned as sidebar favorites, each starting with `/` (up to 50, 200 characters each). Replaces the whole list; duplicates are removed.' })
    @IsOptional() @IsArray() @ArrayMaxSize(NAV_FAVORITES_MAX) @IsString({ each: true }) @MaxLength(200, { each: true })
    @Matches(/^\/[^\s]*$/, { each: true, message: 'Each favorite must be an in-app path starting with /' })
    nav_favorites?: string[];

    /** Ordered app ids of the main rail's favorites (e.g. "crm", "tasks"); replaces the whole list. */
    @ApiProperty({ required: false, type: [String], example: ['crm', 'tasks'], description: 'Ordered app ids pinned to the Favorites group of the main app rail, such as `crm` or `tasks` (up to 30). Replaces the whole list; duplicates are removed.' })
    @IsOptional() @IsArray() @ArrayMaxSize(APP_FAVORITES_MAX) @IsString({ each: true }) @Matches(/^[a-z][a-z0-9-]{0,39}$/, { each: true, message: 'Each favorite app must be an app id like "crm"' })
    app_favorites?: string[];
}
