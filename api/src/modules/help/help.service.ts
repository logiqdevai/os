import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ArticleFrontmatter, Bm25Index, headingsOf, parseArticleSource } from './help-content.utils';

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

interface AppMapNavItem {
    section: string | null;
    label: string;
    to: string;
    permissions: string[];
}

interface AppMapApp {
    id: string;
    label: string;
    basePath: string;
    module: string | null;
    hidden: boolean;
    viewPermissions: string[];
    newAction: { label: string; to: string; permission: string | null } | null;
    nav: AppMapNavItem[];
}

interface AppMap {
    apps: AppMapApp[];
    routes: string[];
    public_routes: string[];
}

/** Folder of the Guide content: src/assets/help in development, dist/assets/help in a build. */
// nest build copies src/assets to dist/src/assets while the code lands in dist/modules/help (same as the PDF fonts).
const CONTENT_DIRS = [join(__dirname, '..', '..', 'src', 'assets', 'help'), join(__dirname, '..', '..', 'assets', 'help'), join(process.cwd(), 'src', 'assets', 'help')];

/**
 * The Guide (21): product documentation of Logiqdev OS, written as Markdown files in src/assets/help and loaded into
 * memory at start-up. One source feeds the public help center (`/guide` in the web app), the in-app assistant, MCP
 * clients (tools + `guide://` resources), the Agent Skill download and `llms.txt`. Content is the same for every
 * organization; only `appMapFor` depends on the caller (screens the member can open).
 */
@Injectable()
export class HelpService implements OnModuleInit {
    private readonly logger = new Logger(HelpService.name);
    private categoryList: HelpCategory[] = [];
    private articles = new Map<string, HelpArticle>();
    private index = new Bm25Index();
    private appMap: AppMap = { apps: [], routes: [], public_routes: [] };
    private readonly appUrl: string;
    private readonly apiUrl: string;

    constructor(config: ConfigService) {
        this.appUrl = (config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        this.apiUrl = (config.get<string>('API_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    }

    onModuleInit() {
        const dir = CONTENT_DIRS.find((d) => existsSync(join(d, '_categories.json')));
        if (!dir) {
            this.logger.warn('Guide content folder not found; the Guide is empty.');
            return;
        }
        this.categoryList = JSON.parse(readFileSync(join(dir, '_categories.json'), 'utf8'));
        if (existsSync(join(dir, '_app-map.json'))) this.appMap = JSON.parse(readFileSync(join(dir, '_app-map.json'), 'utf8'));
        const known = new Set(this.categoryList.map((c) => c.slug));
        for (const folder of readdirSync(dir)) {
            if (folder.startsWith('_') || !known.has(folder) || !statSync(join(dir, folder)).isDirectory()) continue;
            for (const file of readdirSync(join(dir, folder))) {
                if (!file.endsWith('.md') || file.startsWith('_')) continue;
                const parsed = parseArticleSource(readFileSync(join(dir, folder, file), 'utf8'));
                if (!parsed) continue;
                const slug = file.replace(/\.md$/, '');
                this.articles.set(slug, { ...parsed.data, slug, category: folder, body: parsed.body, path: `/guide/${folder}/${slug}` });
            }
        }
        for (const a of this.articles.values()) {
            const category = this.categoryList.find((c) => c.slug === a.category);
            this.index.add(a.slug, [
                { text: a.title, weight: 4 },
                { text: a.keywords.join(' '), weight: 3 },
                { text: `${a.summary} ${category?.title ?? ''}`, weight: 2 },
                { text: headingsOf(a.body).map((h) => h.text).join(' '), weight: 2 },
                { text: a.body, weight: 1 },
            ]);
        }
        this.logger.log(`Guide loaded: ${this.articles.size} articles in ${this.categoryList.length} categories.`);
    }

    // --- Public reads -------------------------------------------------------------------------------------------------

    private sorted(list: HelpArticle[]) {
        return list.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    }

    private listItem(a: HelpArticle) {
        return { slug: a.slug, category: a.category, title: a.title, summary: a.summary, path: a.path };
    }

    categories() {
        const all = [...this.articles.values()];
        return this.categoryList.map((c) => {
            const articles = this.sorted(all.filter((a) => a.category === c.slug));
            return { ...c, article_count: articles.length, articles: articles.map((a) => this.listItem(a)) };
        }).filter((c) => c.article_count > 0);
    }

    category(slug: string) {
        const category = this.categories().find((c) => c.slug === slug);
        if (!category) throw new NotFoundException({ message: 'Guide category not found', code: 'guide_category_not_found' });
        return category;
    }

    /** Search (BM25 over title, keywords, summary, headings and body) or, without a query, the articles of a category. */
    search(query: { q?: string; category?: string; limit?: number }) {
        const limit = Math.min(Math.max(query.limit ?? 10, 1), 50);
        if (!query.q?.trim()) {
            const list = this.sorted([...this.articles.values()].filter((a) => !query.category || a.category === query.category));
            return { query: '', results: list.slice(0, limit).map((a) => ({ ...this.listItem(a), score: null, snippet: null })) };
        }
        const hits = this.index.search(query.q, 200)
            .map((h) => ({ article: this.articles.get(h.id)!, score: h.score }))
            .filter((h) => h.article && (!query.category || h.article.category === query.category))
            .slice(0, limit);
        return {
            query: query.q,
            results: hits.map((h) => ({ ...this.listItem(h.article), score: Math.round(h.score * 100) / 100, snippet: snippet(h.article.body, query.q!) })),
        };
    }

    article(slug: string) {
        const a = this.articles.get(slug);
        if (!a) throw new NotFoundException({ message: 'Guide article not found', code: 'guide_article_not_found' });
        const category = this.categoryList.find((c) => c.slug === a.category)!;
        const siblings = this.sorted([...this.articles.values()].filter((x) => x.category === a.category));
        const at = siblings.findIndex((x) => x.slug === a.slug);
        return {
            ...a,
            category: { slug: category.slug, title: category.title },
            headings: headingsOf(a.body),
            related: a.related.map((r) => this.articles.get(r)).filter((r): r is HelpArticle => !!r).map((r) => this.listItem(r)),
            previous: at > 0 ? this.listItem(siblings[at - 1]) : null,
            next: at >= 0 && at < siblings.length - 1 ? this.listItem(siblings[at + 1]) : null,
            url: `${this.appUrl}${a.path}`,
        };
    }

    allArticles() {
        return this.sorted([...this.articles.values()]);
    }

    // --- App map (screens) -------------------------------------------------------------------------------------------

    /**
     * Screens the caller can open: apps of enabled modules they hold a view permission for, and the nav items they hold a
     * permission for. The assistant puts this in its instructions so its links only point where the member can go.
     */
    appMapFor(ctx: OrgContext) {
        const any = (keys: string[]) => !keys.length || keys.some((k) => ctx.can(k));
        const apps = this.appMap.apps
            .filter((app) => (!app.module || ctx.effective.modules.includes(app.module)) && any(app.viewPermissions))
            .map((app) => ({
                label: app.label,
                path: app.basePath,
                new_action: app.newAction && (!app.newAction.permission || ctx.can(app.newAction.permission)) ? { label: app.newAction.label, path: app.newAction.to } : null,
                screens: app.nav.filter((n) => any(n.permissions)).map((n) => ({ label: n.section ? `${n.section} › ${n.label}` : n.label, path: n.to })),
            }));
        const prefixes = apps.map((a) => a.path);
        // Detail and "new" routes of those apps (e.g. /billing/invoices/:id) so the assistant can link records it reads or creates.
        const detailRoutes = this.appMap.routes.filter((r) => (r.includes(':') || r.endsWith('/new')) && prefixes.some((p) => r === p || r.startsWith(`${p}/`)));
        return { apps, detail_routes: detailRoutes };
    }

    // --- Agent formats -----------------------------------------------------------------------------------------------

    /** https://llmstxt.org — index of the Guide for AI agents (links to the Markdown of each article). */
    llmsTxt() {
        const lines = [
            '# Logiqdev OS Guide',
            '',
            '> Product documentation of Logiqdev OS, a business operating system for agencies and service companies (CRM, proposals, contracts, projects, tasks, time, billing, support, HR and more). Each article explains how to do one thing in the app, with links to the right screens.',
            '',
            `App: ${this.appUrl} · Guide: ${this.appUrl}/guide · MCP server: ${this.apiUrl}/mcp (tools \`help_articles_search\` and \`help_articles_get\` read this Guide; the other tools act in the user's organization with their own permissions).`,
            '',
            `REST API reference for developers: ${this.appUrl}/api-reference/llms.txt (every endpoint as Markdown; all of them in ${this.appUrl}/api-reference/llms-full.txt).`,
            '',
        ];
        for (const c of this.categories()) {
            lines.push(`## ${c.title}`, '');
            lines.push(`Category index: ${this.llmsUrl(c.slug)}`, '');
            for (const a of c.articles) lines.push(`- [${a.title}](${this.llmsUrl(c.slug, a.slug)}): ${a.summary}`);
            lines.push('');
        }
        return lines.join('\n');
    }

    /** Every article in one Markdown document (`llms-full.txt`). App links are made absolute. */
    llmsFullTxt() {
        const parts = [`# Logiqdev OS Guide\n\nApp: ${this.appUrl}\n`];
        for (const c of this.categories()) {
            parts.push(`\n# ${c.title}\n\n${c.description}\n`);
            for (const s of c.articles) parts.push(this.articleMarkdown(s.slug, 2));
        }
        return parts.join('\n');
    }

    /** The llms.txt URL of a Guide page on the app domain: any Guide page URL + `/llms.txt` (proxied to this API). */
    llmsUrl(category?: string, slug?: string) {
        return `${this.appUrl}/guide${category ? `/${category}` : ''}${slug ? `/${slug}` : ''}/llms.txt`;
    }

    /** `GET /guide/:category/llms.txt`: one category as an llms.txt index (title, description, its articles). */
    categoryLlmsTxt(categorySlug: string) {
        const c = this.category(categorySlug);
        return [
            `# Logiqdev OS Guide: ${c.title}`,
            '',
            `> ${c.description}`,
            '',
            `Page: ${this.appUrl}/guide/${c.slug} · Whole Guide: ${this.llmsUrl()}`,
            '',
            '## Articles',
            '',
            ...c.articles.map((a) => `- [${a.title}](${this.llmsUrl(c.slug, a.slug)}): ${a.summary}`),
            '',
        ].join('\n');
    }

    /** `GET /guide/:category/:slug/llms.txt`: one article as Markdown for AI agents (404 when it is not in that category). */
    articleLlmsTxt(categorySlug: string, slug: string) {
        const a = this.articles.get(slug);
        if (!a || a.category !== categorySlug) throw new NotFoundException({ message: 'Guide article not found', code: 'guide_article_not_found' });
        return `${this.articleMarkdown(slug)}\n---\nMore in this category: ${this.llmsUrl(categorySlug)} · Whole Guide: ${this.llmsUrl()}\n`;
    }

    /** One article as standalone Markdown with absolute links (`GET /guide/articles/:slug.md`, MCP resources). */
    articleMarkdown(slug: string, level = 1) {
        const a = this.articles.get(slug);
        if (!a) throw new NotFoundException({ message: 'Guide article not found', code: 'guide_article_not_found' });
        const shift = '#'.repeat(level - 1);
        const body = this.absoluteLinks(a.body).replace(/^(#{1,5})\s/gm, (_m, h: string) => `${shift}${h} `);
        const meta = [
            `Source: ${this.appUrl}${a.path}`,
            a.permissions.length ? `Permissions: ${a.permissions.join(', ')}` : null,
            a.mcp_tools.length ? `MCP tools: ${a.mcp_tools.join(', ')}` : null,
        ].filter(Boolean).join(' · ');
        return `${'#'.repeat(level)} ${a.title}\n\n${a.summary}\n\n${meta}\n\n${body}\n`;
    }

    /**
     * Agent Skill (SKILL.md) for Claude and other agents that load skills: when to use it, how to reach the live Guide and the
     * MCP tools, and the full article index. The articles themselves stay online so the skill never goes stale.
     */
    skillMd() {
        const index = this.categories().map((c) => `### ${c.title}\n${c.articles.map((a) => `- ${a.title} — ${this.llmsUrl(c.slug, a.slug)}`).join('\n')}`).join('\n\n');
        return [
            '---',
            'name: logiqdev-os-guide',
            'description: How to do things in Logiqdev OS (CRM, proposals, contracts, projects, tasks, time tracking, calendar, billing and invoices, expenses, HR, support, messaging, campaigns, docs, files, automation, client portal, administration, integrations and MCP). Use it whenever the user asks how to do something in Logiqdev OS, where a screen or setting is, or which permission is needed, and before acting through the Logiqdev MCP tools.',
            '---',
            '',
            '# Logiqdev OS Guide',
            '',
            `Logiqdev OS is a web app at ${this.appUrl}. This skill tells you how to answer "how do I…" questions about it and how to act in it.`,
            '',
            '## How to answer',
            '1. Find the right article: pick it from the index below, or search with the MCP tool `help_articles_search` (query in plain words) when the Logiqdev MCP server is connected.',
            '2. Read it: fetch its llms.txt URL below (any Guide page URL + `/llms.txt`), or call `help_articles_get` with its slug.',
            `3. Answer with numbered steps and clickable links to the screens. App links in the articles are root-relative; prefix them with ${this.appUrl}.`,
            '4. Mention the permission needed when the article lists one; the user may need to ask an admin.',
            '5. If the Logiqdev MCP server is connected and the user wants it done, use the tools listed in the article (`MCP tools:`) instead of only explaining. Tools run with the user\'s own permissions; sensitive tools need the user\'s confirmation.',
            '',
            'Never invent screens, buttons or settings. If no article covers the question, say so and suggest the closest article.',
            '',
            `Full Guide in one file: ${this.apiUrl}/guide/llms-full.txt · MCP server: ${this.apiUrl}/mcp`,
            '',
            '## Article index',
            '',
            index,
            '',
        ].join('\n');
    }

    private absoluteLinks(md: string) {
        return md.replace(/\]\((\/[^)\s]*)\)/g, (_m, path: string) => `](${this.appUrl}${path})`);
    }
}

/** ~200 characters of the body around the first query term, Markdown syntax stripped. */
function snippet(body: string, query: string) {
    const plain = body.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*`>|_]/g, '').replace(/\s+/g, ' ').trim();
    const words = query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
    const lower = plain.toLowerCase();
    const at = words.map((w) => lower.indexOf(w.slice(0, Math.max(3, w.length - 2)))).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
    const start = Math.max(0, at - 60);
    return `${start > 0 ? '…' : ''}${plain.slice(start, start + 200).trim()}${start + 200 < plain.length ? '…' : ''}`;
}
