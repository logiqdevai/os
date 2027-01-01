import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { HelpService } from './help.service';
import { HelpArticleSlugSchema, HelpSearchSchema } from './dto/help.dto';

/** Guide tools (21): every MCP client and the in-app assistant can read the product documentation. */
@Injectable()
export class HelpMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly help: HelpService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, permission: 'platform.help.read', resource_type: 'guide_article', read_only: true };
        this.registry.registerMany([
            {
                ...base,
                name: 'help_articles_search',
                description: 'Search the Logiqdev OS Guide (product documentation) for how to do something in the app, e.g. "invoice a lead", "invite a member", "connect Stripe". Returns article slugs, titles, summaries and snippets. Call help_articles_get to read one.',
                input: HelpSearchSchema,
                handler: async (_ctx, a) => this.help.search(a),
            },
            {
                ...base,
                name: 'help_articles_get',
                description: 'Read one Guide article: step-by-step instructions with links to the app screens (root-relative, e.g. /billing/invoices), the permission keys needed and the MCP tools that do the same thing.',
                input: HelpArticleSlugSchema,
                handler: async (_ctx, a) => {
                    const article = this.help.article(a.slug);
                    return { slug: article.slug, title: article.title, category: article.category, summary: article.summary, url: article.url, permissions: article.permissions, mcp_tools: article.mcp_tools, related: article.related, body: article.body };
                },
            },
        ]);
        // Every article is also an MCP resource (guide://articles/<slug>, Markdown with absolute links).
        this.registry.registerResources({
            scheme: 'guide',
            permission: 'platform.help.read',
            list: () => [
                { uri: 'guide://llms-full', name: 'logiqdev-os-guide', title: 'Logiqdev OS Guide (all articles)', description: 'The whole product documentation in one Markdown document.', mimeType: 'text/markdown' },
                ...this.help.allArticles().map((a) => ({ uri: `guide://articles/${a.slug}`, name: a.slug, title: a.title, description: a.summary, mimeType: 'text/markdown' })),
            ],
            read: (_ctx, uri) => {
                if (uri === 'guide://llms-full') return { uri, mimeType: 'text/markdown', text: this.help.llmsFullTxt() };
                const slug = uri.match(/^guide:\/\/articles\/([a-z0-9-]+)$/)?.[1];
                if (!slug) return null;
                try {
                    return { uri, mimeType: 'text/markdown', text: this.help.articleMarkdown(slug) };
                } catch {
                    return null;
                }
            },
        });
    }
}
