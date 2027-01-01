import { Link, useParams } from "react-router-dom";
import { Braces, ChevronRight, FileText } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useApiReferenceNav } from "@/features/api-reference/hooks/use-api-reference";
import { MethodBadge } from "../components/method-badge";
import { Routes } from "@/routes/routes";

/**
 * /api-reference/:tag — a tag's endpoints (public): method, path and summary of each, linking to the endpoint pages.
 * @api GET /api-reference/nav
 * @states loading · not found · error · list
 */
export default function ApiTagPage() {
    const { tag: slug } = useParams();
    const nav = useApiReferenceNav();
    const section = nav.data?.sections.find((s) => s.tags.some((t) => t.slug === slug));
    const tag = section?.tags.find((t) => t.slug === slug);
    usePageMetadata({ title: tag ? `${tag.name} · API reference` : "API reference" });

    if (nav.isLoading) return <main className="mx-auto max-w-4xl space-y-3 px-4 py-10 md:px-8">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</main>;
    if (nav.error) return <main className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={nav.error} onRetry={() => nav.refetch()} /></main>;
    if (!tag || !section) {
        return (
            <main className="mx-auto max-w-3xl px-4 py-10">
                <EmptyState icon={Braces} title="Section not found" description="It may have been renamed." action={<Link className="text-info hover:underline" to={Routes.apiReference.root}>API reference home</Link>} />
            </main>
        );
    }
    return (
        <main className="mx-auto w-full max-w-4xl px-4 py-8 md:px-8 md:py-10">
            <nav className="mb-3 flex items-center gap-1 text-[13px] text-muted-foreground" aria-label="Breadcrumb">
                <Link to={Routes.apiReference.root} className="hover:text-foreground">API reference</Link>
                <ChevronRight className="size-3.5" />
                <span>{section.title}</span>
            </nav>
            <h1 className="text-2xl font-semibold md:text-[28px]">{tag.title}</h1>
            {tag.description && <Markdown source={tag.description} className="mt-3 text-[15px] text-muted-foreground" />}
            <p className="mt-4 text-[14px] text-muted-foreground">
                {tag.operations.length} {tag.operations.length === 1 ? "endpoint" : "endpoints"} in {tag.name}.{" "}
                <a href={Routes.apiReference.tagLlms(tag.slug)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">
                    <FileText className="size-3.5" /> All of them as Markdown
                </a>
            </p>
            <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border">
                {tag.operations.map((o) => (
                    <li key={o.slug}>
                        <Link to={Routes.apiReference.operation(tag.slug, o.slug)} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50">
                            <MethodBadge method={o.method} className="w-16" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[14px] font-medium">{o.summary}</span>
                                <code className="block truncate font-mono text-[12px] text-muted-foreground">{o.path}</code>
                            </span>
                            <ChevronRight className="size-4 flex-none text-muted-foreground" />
                        </Link>
                    </li>
                ))}
            </ul>
        </main>
    );
}
