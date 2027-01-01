import { ArticleFrontmatter } from './help-content.interface';

export interface HelpCategory {
    slug: string;
    title: string;
    description: string;
    icon: string;
    /** ModuleKey the category documents; null for cross-module categories. */
    module: string | null;
}

export interface HelpArticle extends ArticleFrontmatter {
    slug: string;
    category: string;
    body: string;
    /** Root-relative Guide URL, e.g. `/guide/billing/create-an-invoice`. */
    path: string;
}

export interface AppMapNavItem {
    section: string | null;
    label: string;
    to: string;
    permissions: string[];
}

export interface AppMapApp {
    id: string;
    label: string;
    basePath: string;
    module: string | null;
    hidden: boolean;
    viewPermissions: string[];
    newAction: { label: string; to: string; permission: string | null } | null;
    nav: AppMapNavItem[];
}

export interface AppMap {
    apps: AppMapApp[];
    routes: string[];
    public_routes: string[];
}
