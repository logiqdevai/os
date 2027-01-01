import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Braces, ChevronRight, FileText, Globe, KeyRound, Lock } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { CopyButton } from "@/components/ui/copy-button";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorStatus } from "@/lib/api-error";
import { useApiOperation } from "@/features/api-reference/hooks/use-api-reference";
import type { ApiResponse } from "@/features/api-reference/interfaces/api-reference.interfaces";
import { MethodBadge } from "../components/method-badge";
import { ParameterList, SchemaProperties } from "../components/schema-fields";
import { typeLabel } from "../components/schema-type-label";
import { CodeSamples } from "../components/code-samples";
import { Routes } from "@/routes/routes";

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="mt-9">
            <div className="mb-1 flex items-baseline gap-2 border-b border-border pb-2">
                <h2 className="text-[15px] font-semibold">{title}</h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

const statusTone = (s: string) => (s.startsWith("2") ? "text-success" : s.startsWith("4") || s.startsWith("5") ? "text-destructive" : "text-muted-foreground");

function ResponseBlock({ r }: { r: ApiResponse }) {
    return (
        <div className="mt-4">
            <div className="flex flex-wrap items-baseline gap-2">
                <span className={`font-mono text-[13px] font-semibold ${statusTone(r.status)}`}>{r.status}</span>
                <span className="text-[13.5px] text-foreground">{r.description}</span>
                {r.content_type && <code className="font-mono text-[11.5px] text-muted-foreground">{r.content_type}</code>}
            </div>
            {r.schema ? (
                r.content_type === "application/octet-stream" || r.schema.format === "binary" ? (
                    <p className="mt-1 text-[13.5px] text-muted-foreground">The file itself (binary).</p>
                ) : (
                    <>
                        {(r.schema.type === "array" || r.schema.oneOf) && <p className="mt-1 text-[13px] text-muted-foreground">Returns a {typeLabel(r.schema)}.</p>}
                        <SchemaProperties schema={r.schema} />
                    </>
                )
            ) : (
                <p className="mt-1 text-[13.5px] text-muted-foreground">No response body.</p>
            )}
        </div>
    );
}

/**
 * /api-reference/:tag/:slug — one endpoint (public): method and URL, description, authentication, path / query / header
 * parameters, request body and responses as expandable field lists; on the right the request in cURL, JavaScript,
 * Python and PHP and the example response. Links to the page's Markdown (`/llms.txt`) for AI agents.
 * @api GET /api-reference/operations/:tag/:slug
 * @states loading · not found · error · endpoint
 */
export default function ApiEndpointPage() {
    const { tag, slug } = useParams();
    const q = useApiOperation(tag, slug);
    const op = q.data;
    usePageMetadata({ title: op ? `${op.summary} · API reference` : "API reference" });
    useEffect(() => { window.scrollTo(0, 0); }, [tag, slug]);

    if (q.isLoading) {
        return (
            <main className="mx-auto w-full max-w-[1400px] space-y-3 px-4 py-10 md:px-8">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-9 w-2/3" />
                <Skeleton className="h-8 w-1/2" />
                {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-4 w-full max-w-2xl" />)}
            </main>
        );
    }
    if (q.error || !op) {
        return (
            <main className="mx-auto w-full max-w-3xl px-4 py-10">
                {getApiErrorStatus(q.error) === 404 ? (
                    <EmptyState icon={Braces} title="Endpoint not found" description="It may have been renamed or removed." action={<Link className="text-info hover:underline" to={Routes.apiReference.root}>API reference home</Link>} />
                ) : (
                    <ErrorState error={q.error} onRetry={() => q.refetch()} />
                )}
            </main>
        );
    }

    const fullUrl = `${op.base_url}${op.path}`;
    const success = op.responses.filter((r) => r.status.startsWith("2"));
    const others = op.responses.filter((r) => !r.status.startsWith("2"));
    return (
        <main className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 py-8 md:px-8 md:py-10 xl:grid-cols-[minmax(0,1fr)_440px]">
            <article className="min-w-0 max-w-3xl">
                <nav className="mb-3 flex items-center gap-1 text-[13px] text-muted-foreground" aria-label="Breadcrumb">
                    <Link to={Routes.apiReference.root} className="hover:text-foreground">API reference</Link>
                    <ChevronRight className="size-3.5" />
                    <span>{op.section.title}</span>
                    <ChevronRight className="size-3.5" />
                    <Link to={Routes.apiReference.tag(op.tag.slug)} className="hover:text-foreground">{op.tag.title}</Link>
                </nav>
                <h1 className="text-2xl font-semibold leading-tight md:text-[28px]">{op.summary}</h1>
                {op.deprecated && <p className="mt-2 text-[13px] font-medium text-warning">Deprecated: avoid this endpoint in new code.</p>}

                <div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <MethodBadge method={op.method} />
                    <code className="min-w-0 flex-1 truncate font-mono text-[13px]">
                        <span className="text-muted-foreground">{op.base_url}</span>
                        {op.path}
                    </code>
                    <CopyButton text={fullUrl} iconOnly variant="ghost" size="icon-sm" aria-label="Copy URL" />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1 text-[12.5px] text-muted-foreground">
                    <CopyButton text={op.url} label="Copy link" variant="ghost" size="sm" />
                    {/* This endpoint as Markdown for AI agents: any reference page URL + /llms.txt (proxied to the API). */}
                    <a href={Routes.apiReference.operationLlms(op.tag.slug, op.slug)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 font-medium hover:bg-accent hover:text-foreground">
                        <FileText className="size-4" /> llms.txt
                    </a>
                </div>

                {op.description && <Markdown source={op.description} className="mt-5 text-[15px] text-muted-foreground" />}

                <Section title="Authentication">
                    {op.auth.required ? (
                        <div className="space-y-3 py-3 text-[13.5px] text-muted-foreground">
                            <p className="flex items-start gap-2">
                                <Lock className="mt-0.5 size-4 flex-none" />
                                <span>
                                    Send an API key or access token as <code className="rounded bg-secondary px-1 font-mono text-[12px] text-foreground">Authorization: Bearer …</code>, or the API key in{" "}
                                    <code className="rounded bg-secondary px-1 font-mono text-[12px] text-foreground">X-Api-Key</code>.{" "}
                                    <Link to={`${Routes.apiReference.root}#authentication`} className="text-info hover:underline">More about authentication</Link>
                                </span>
                            </p>
                            {op.permissions && (
                                <div className="flex flex-wrap items-center gap-1.5 pl-6">
                                    <span className="inline-flex items-center gap-1 text-foreground"><KeyRound className="size-3.5" /> {op.permissions.mode === "member" ? "Any member of the organization" : op.permissions.mode === "any" && op.permissions.keys.length > 1 ? "Needs one of" : "Needs"}</span>
                                    {op.permissions.keys.map((k) => (
                                        <code key={k} className="rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-[11.5px] text-foreground">{k}</code>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="flex items-center gap-2 py-3 text-[13.5px] text-muted-foreground"><Globe className="size-4" /> None: this endpoint is public and needs no credential.</p>
                    )}
                </Section>

                {op.parameters.path.length > 0 && <Section title="Path parameters"><ParameterList fields={op.parameters.path} /></Section>}
                {op.parameters.query.length > 0 && <Section title="Query parameters"><ParameterList fields={op.parameters.query} /></Section>}
                {op.parameters.header.length > 0 && <Section title="Headers"><ParameterList fields={op.parameters.header} /></Section>}
                {op.request_body && (
                    <Section title="Request body" aside={<code className="font-mono text-[11.5px] text-muted-foreground">{op.request_body.content_type}</code>}>
                        <SchemaProperties schema={op.request_body.schema} />
                    </Section>
                )}
                <Section title="Response">
                    {success.length ? success.map((r) => <ResponseBlock key={r.status} r={r} />) : <p className="py-3 text-[13.5px] text-muted-foreground">No documented success response.</p>}
                </Section>
                {others.length > 0 && <Section title="Other responses">{others.map((r) => <ResponseBlock key={r.status} r={r} />)}</Section>}
                <Section title="Errors">
                    <p className="py-3 text-[13.5px] text-muted-foreground">
                        Errors answer <code className="rounded bg-secondary px-1 font-mono text-[12px] text-foreground">{"{ statusCode, code, message }"}</code>. See{" "}
                        <Link to={`${Routes.apiReference.root}#errors`} className="text-info hover:underline">Errors</Link> for the status codes.
                    </p>
                </Section>

                <nav className="mt-12 grid gap-3 border-t border-border pt-6 sm:grid-cols-2" aria-label="Previous and next endpoint">
                    {op.previous ? (
                        <Link to={Routes.apiReference.operation(op.previous.tag_slug, op.previous.slug)} className="rounded-lg border border-border p-3 hover:bg-accent/50">
                            <span className="flex items-center gap-1 text-[12px] text-muted-foreground"><ArrowLeft className="size-3.5" /> Previous</span>
                            <span className="mt-0.5 block text-[13.5px] font-medium">{op.previous.summary}</span>
                        </Link>
                    ) : <span />}
                    {op.next && (
                        <Link to={Routes.apiReference.operation(op.next.tag_slug, op.next.slug)} className="rounded-lg border border-border p-3 text-right hover:bg-accent/50">
                            <span className="flex items-center justify-end gap-1 text-[12px] text-muted-foreground">Next <ArrowRight className="size-3.5" /></span>
                            <span className="mt-0.5 block text-[13.5px] font-medium">{op.next.summary}</span>
                        </Link>
                    )}
                </nav>
            </article>

            <aside className="min-w-0 xl:sticky xl:top-[4.5rem] xl:h-fit">
                <CodeSamples key={`${op.tag.slug}/${op.slug}`} op={op} />
            </aside>
        </main>
    );
}
