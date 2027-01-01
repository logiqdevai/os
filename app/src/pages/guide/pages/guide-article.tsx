import { useEffect } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, FileText } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { CopyButton } from "@/components/ui/copy-button";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorStatus } from "@/lib/api-error";
import { useGuideArticle, useGuideCategory } from "@/features/guide/hooks/use-guide";
import { Routes } from "@/routes/routes";

/**
 * /guide/:category/:slug — one Guide article (public): category sidebar, body, "On this page", related, previous / next.
 * Links in the body to app screens (/billing/invoices…) open the app (sign-in first when needed).
 * @api GET /guide/articles/:slug · GET /guide/categories/:slug
 * @states loading · not found · error · article
 */
export default function GuideArticlePage() {
    const { category: categorySlug, slug } = useParams();
    const { hash } = useLocation();
    const article = useGuideArticle(slug);
    const category = useGuideCategory(categorySlug);
    const a = article.data;
    usePageMetadata({ title: a ? `${a.title} · Guide` : "Guide" });

    useEffect(() => {
        if (a && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
        else window.scrollTo(0, 0);
    }, [a, hash]);

    if (article.isLoading) {
        return (
            <main className="mx-auto w-full max-w-3xl space-y-3 px-4 py-10">
                <Skeleton className="h-9 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                {Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
            </main>
        );
    }
    if (article.error || !a) {
        return (
            <main className="mx-auto w-full max-w-3xl px-4 py-10">
                {getApiErrorStatus(article.error) === 404 ? (
                    <EmptyState icon={BookOpen} title="Article not found" description="It may have been moved or renamed." action={<Link className="text-info hover:underline" to={Routes.guide.root}>Search the Guide</Link>} />
                ) : (
                    <ErrorState error={article.error} onRetry={() => article.refetch()} />
                )}
            </main>
        );
    }
    // An old link with the wrong category: send it to the article's real address.
    if (a.category.slug !== categorySlug) return <Navigate to={a.path + hash} replace />;

    const toc = a.headings.filter((h) => h.level === 2);
    return (
        <main className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-8 md:px-6 md:py-10 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_200px]">
            <aside className="hidden lg:block">
                <nav className="sticky top-24 space-y-1 text-[13px]" aria-label={`${a.category.title} articles`}>
                    <Link to={Routes.guide.article(a.category.slug)} className="mb-2 block font-semibold text-foreground">{a.category.title}</Link>
                    {category.data?.articles.map((x) => (
                        <Link key={x.slug} to={x.path} className={x.slug === a.slug ? "block rounded-md bg-secondary px-2 py-1.5 font-medium text-foreground" : "block rounded-md px-2 py-1.5 text-muted-foreground hover:text-foreground"}>
                            {x.title}
                        </Link>
                    ))}
                </nav>
            </aside>

            <article className="min-w-0">
                <nav className="mb-5 flex items-center gap-1 text-[13px] text-muted-foreground" aria-label="Breadcrumb">
                    <Link to={Routes.guide.root} className="hover:text-foreground">Guide</Link>
                    <ChevronRight className="size-3.5" />
                    <Link to={Routes.guide.article(a.category.slug)} className="hover:text-foreground">{a.category.title}</Link>
                </nav>
                <header className="mb-6 space-y-2">
                    <h1 className="text-2xl font-semibold leading-tight md:text-3xl">{a.title}</h1>
                    <p className="text-[15px] text-muted-foreground">{a.summary}</p>
                    <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                        <CopyButton text={a.url} label="Copy link" variant="ghost" size="sm" />
                        {/* The article as Markdown for AI agents: any Guide page URL + /llms.txt (proxied to the API). */}
                        <a href={`${a.path}/llms.txt`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 font-medium hover:bg-accent hover:text-foreground">
                            <FileText className="size-3.5" /> llms.txt
                        </a>
                        <CopyButton text={`${a.url}/llms.txt`} label="Copy llms.txt link" variant="ghost" size="sm" />
                    </div>
                </header>
                <Markdown source={a.body} softBreaks className="break-words text-[15px] [&_li]:my-1" />

                {a.related.length > 0 && (
                    <section className="mt-10 rounded-2xl border border-border bg-card p-5">
                        <h2 className="text-sm font-semibold">Related</h2>
                        <ul className="mt-2 space-y-1.5">
                            {a.related.map((r) => <li key={r.slug}><Link to={r.path} className="text-[14px] text-info hover:underline">{r.title}</Link></li>)}
                        </ul>
                    </section>
                )}

                <nav className="mt-8 grid gap-3 sm:grid-cols-2" aria-label="Previous and next articles">
                    {a.previous ? (
                        <Link to={a.previous.path} className="rounded-xl border border-border p-4 transition-colors hover:border-border-strong">
                            <span className="flex items-center gap-1 text-[12px] text-muted-foreground"><ArrowLeft className="size-3.5" /> Previous</span>
                            <span className="mt-1 block font-medium">{a.previous.title}</span>
                        </Link>
                    ) : <span />}
                    {a.next && (
                        <Link to={a.next.path} className="rounded-xl border border-border p-4 text-right transition-colors hover:border-border-strong">
                            <span className="flex items-center justify-end gap-1 text-[12px] text-muted-foreground">Next <ArrowRight className="size-3.5" /></span>
                            <span className="mt-1 block font-medium">{a.next.title}</span>
                        </Link>
                    )}
                </nav>
            </article>

            {toc.length > 1 && (
                <aside className="hidden xl:block">
                    <nav className="sticky top-24 space-y-1.5 text-[13px]" aria-label="On this page">
                        <p className="mb-2 font-semibold text-foreground">On this page</p>
                        {toc.map((h) => <a key={h.id} href={`#${h.id}`} className="block text-muted-foreground hover:text-foreground">{h.text}</a>)}
                    </nav>
                </aside>
            )}
        </main>
    );
}
