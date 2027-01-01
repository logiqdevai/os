import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, Download, FileText } from "lucide-react";
import { CodeBlock } from "@/components/ui/code-block";
import { CopyButton } from "@/components/ui/copy-button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useApiReferenceNav } from "@/features/api-reference/hooks/use-api-reference";
import { apiUrl } from "@/lib/api-url";
import { Routes } from "@/routes/routes";

const ERRORS: [string, string][] = [
    ["400", "Invalid input. `errors` lists each field and what is wrong with it."],
    ["401", "Missing, expired or revoked credential."],
    ["403", "The credential works but lacks a permission; `permissions` lists the keys needed."],
    ["404", "Not found, or not visible to you (no difference is made, on purpose)."],
    ["409", "Conflicts with the record's current state (for example, already sent)."],
    ["413", "Request body too large."],
    ["429", "Too many requests: wait and retry with backoff."],
    ["5xx", "Something failed on our side. Safe to retry reads; check before retrying writes."],
];

/** Markdown overview as one plain line for a card (no backticks or bold markers). */
const plain = (md: string) => md.split(/\n\s*\n/)[0].replace(/`|\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

function H2({ id, children }: { id: string; children: React.ReactNode }) {
    return <h2 id={id} className="mt-12 scroll-mt-20 border-b border-border pb-2 text-lg font-semibold">{children}</h2>;
}

const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-secondary px-1 font-mono text-[12.5px] text-foreground">{children}</code>;

/**
 * /api-reference — introduction (public): base URL, authentication, organization, requests and pagination, errors,
 * files for AI agents (llms.txt) and the OpenAPI document, then every section with its endpoint count.
 * @api GET /api-reference/nav
 */
export default function ApiIntroductionPage() {
    const nav = useApiReferenceNav();
    const { hash } = useLocation();
    usePageMetadata({ title: "API reference" });
    useEffect(() => {
        if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    }, [hash]);
    const base = nav.data?.base_url ?? "";
    const first = (slug: string) => {
        const t = nav.data?.sections.find((s) => s.slug === slug)?.tags[0];
        return t ? Routes.apiReference.tag(t.slug) : Routes.apiReference.root;
    };

    return (
        <main className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8 md:py-10">
            <div className="max-w-3xl">
                <p className="text-[13px] font-medium text-muted-foreground">API reference</p>
                <h1 className="mt-1 text-3xl font-semibold leading-tight">Introduction</h1>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                    The Logiqdev OS REST API gives your scripts and integrations the same actions people have in the app: CRM, proposals, contracts, projects, tasks, time, billing,
                    support, people and more. {nav.data && <>It has <strong className="text-foreground">{nav.data.operation_count} endpoints</strong>, all listed here.</>}
                </p>

                <H2 id="base-url">Base URL</H2>
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    {nav.isLoading ? <Skeleton className="h-4 w-60" /> : <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{base}</code>}
                    {base && <CopyButton text={base} iconOnly variant="ghost" size="icon-sm" aria-label="Copy base URL" />}
                </div>

                <H2 id="authentication">Authentication</H2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
                    Create an API key under <Link to={Routes.admin.apiKeys} className="text-info hover:underline">Admin → API keys</Link> (keys start with <Code>lqk_</Code>) and send it as a
                    Bearer token, or in the <Code>X-Api-Key</Code> header. A key acts with its owner's permissions (a person or a service account), narrowed by its scopes and allowed IP
                    addresses. Keep keys on your server: never put them in browser or mobile code. <Link to={Routes.guide.createApiKeys} className="text-info hover:underline">How to create and rotate keys</Link>
                </p>
                <CodeBlock className="mt-4" language="bash" code={`curl "${base || "https://api.example.com"}/crm/contacts?limit=10" \\\n  -H "Authorization: Bearer $LOGIQDEV_API_KEY"`} />

                <H2 id="organization">Organization</H2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
                    Every request acts in one organization, taken from the credential. A person who belongs to several organizations picks one with the <Code>X-Organization-Id</Code> header;
                    API keys always act in the organization they were created in and ignore it.
                </p>

                <H2 id="requests">Requests and pagination</H2>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-muted-foreground">
                    <li>Bodies are JSON (<Code>Content-Type: application/json</Code>). File uploads use <Code>multipart/form-data</Code>.</li>
                    <li>Lists take <Code>page</Code> (from 1) and <Code>limit</Code> and answer <Code>{"{ data, pagination: { total, page, limit, total_pages, has_next, has_prev } }"}</Code>.</li>
                    <li>Dates and times are ISO 8601 strings. Money amounts are decimal strings, such as <Code>"120.00"</Code>.</li>
                    <li>Records you cannot see answer 404, as if they did not exist.</li>
                </ul>

                <H2 id="errors">Errors</H2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
                    Every error has the same shape, with a stable machine-readable <Code>code</Code> to branch on (the <Code>message</Code> is for people and may change).
                </p>
                <CodeBlock className="mt-4" language="json" code={JSON.stringify({ statusCode: 403, code: "permission_denied", message: "You need crm.contacts.update", permissions: ["crm.contacts.update"] }, null, 2)} />
                <div className="mt-4 overflow-hidden rounded-lg border border-border">
                    <table className="w-full text-left text-[13.5px]">
                        <tbody className="divide-y divide-border">
                            {ERRORS.map(([status, text]) => (
                                <tr key={status}>
                                    <td className="w-20 px-3 py-2 align-top font-mono font-semibold text-foreground">{status}</td>
                                    <td className="px-3 py-2 text-muted-foreground">{text.split("`").map((part, i) => (i % 2 ? <Code key={i}>{part}</Code> : part))}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <H2 id="agents">For AI agents and tools</H2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
                    Every page of this reference is also plain Markdown: add <Code>/llms.txt</Code> to its address. The OpenAPI document works with Postman, Insomnia and client generators.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <a href={Routes.apiReference.llms} target="_blank" rel="noreferrer" className="rounded-lg border border-border p-3 hover:bg-accent/50">
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="mt-2 block text-[13.5px] font-medium">llms.txt</span>
                        <span className="block text-[12.5px] text-muted-foreground">Index of every endpoint</span>
                    </a>
                    <a href={Routes.apiReference.llmsFull} target="_blank" rel="noreferrer" className="rounded-lg border border-border p-3 hover:bg-accent/50">
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="mt-2 block text-[13.5px] font-medium">llms-full.txt</span>
                        <span className="block text-[12.5px] text-muted-foreground">The whole reference in one file</span>
                    </a>
                    <a href={apiUrl("/api-reference/openapi.json")} target="_blank" rel="noreferrer" download className="rounded-lg border border-border p-3 hover:bg-accent/50">
                        <Download className="size-4 text-muted-foreground" />
                        <span className="mt-2 block text-[13.5px] font-medium">openapi.json</span>
                        <span className="block text-[12.5px] text-muted-foreground">OpenAPI 3.0 document</span>
                    </a>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                    <BookOpen className="size-4" /> How to do things in the app itself: the <Link to={Routes.guide.root} className="text-info hover:underline">Guide</Link>.
                </p>
            </div>

            <H2 id="sections">Endpoints</H2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {nav.isLoading && Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
                {nav.data?.sections.map((s) => {
                    const count = s.tags.reduce((n, t) => n + t.operations.length, 0);
                    return (
                        <Link key={s.slug} to={first(s.slug)} className="group rounded-xl border border-border bg-card p-4 hover:bg-accent/40">
                            <span className="flex items-center justify-between">
                                <span className="text-[14.5px] font-semibold">{s.title}</span>
                                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                            </span>
                            <span className="mt-1 block text-[12.5px] text-muted-foreground">{count} endpoints</span>
                            <span className="mt-2 line-clamp-3 text-[13px] leading-snug text-muted-foreground">{s.description ? plain(s.description) : s.tags.map((t) => t.title).join(" · ")}</span>
                        </Link>
                    );
                })}
            </div>
        </main>
    );
}
