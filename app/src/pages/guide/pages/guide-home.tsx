import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useGuideCategories } from "@/features/guide/hooks/use-guide";
import { GuideSearch } from "../components/guide-search";
import { guideIcon } from "../components/guide-icons";
import { Routes } from "@/routes/routes";

/**
 * /guide — Guide home (public): search and every category with its first articles.
 * @api GET /guide/categories · GET /guide/articles?q=
 * @states loading · error · categories
 */
export default function GuideHome() {
    const categories = useGuideCategories();
    usePageMetadata({ title: "Guide" });
    const start = categories.data?.find((c) => c.slug === "getting-started");

    return (
        <main className="mx-auto w-full max-w-6xl px-4 pb-16 md:px-6">
            <section className="mx-auto max-w-2xl py-12 text-center md:py-16">
                <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">How can we help?</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">Step-by-step guides for every part of Logiqdev OS. Signed in? Ask the AI assistant in the app (the sparkles button) and it answers from this Guide.</p>
                <GuideSearch large autoFocus className="mt-7" />
            </section>

            {start && (
                <section className="mb-10 rounded-2xl border border-border bg-card p-5 md:p-6">
                    <h2 className="text-base font-semibold">New here? Start with these</h2>
                    <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                        {start.articles.slice(0, 6).map((a) => (
                            <li key={a.slug}><Link to={a.path} className="text-[14px] text-info hover:underline">{a.title}</Link></li>
                        ))}
                    </ul>
                </section>
            )}

            {categories.isLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
            ) : categories.error ? (
                <ErrorState error={categories.error} onRetry={() => categories.refetch()} />
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {categories.data?.map((c) => {
                        const Icon = guideIcon(c.icon);
                        return (
                            <section key={c.slug} className="flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-border-strong">
                                <Link to={Routes.guide.article(c.slug)} className="flex items-start gap-3">
                                    <span className="grid size-9 flex-none place-items-center rounded-lg bg-secondary text-foreground"><Icon className="size-[18px]" /></span>
                                    <span className="min-w-0">
                                        <span className="block font-semibold">{c.title}</span>
                                        <span className="line-clamp-2 block text-[13px] text-muted-foreground">{c.description}</span>
                                    </span>
                                </Link>
                                <ul className="mt-3 flex-1 space-y-1.5">
                                    {c.articles.slice(0, 4).map((a) => (
                                        <li key={a.slug}><Link to={a.path} className="line-clamp-1 text-[13.5px] text-foreground/90 hover:text-info hover:underline">{a.title}</Link></li>
                                    ))}
                                </ul>
                                <Link to={Routes.guide.article(c.slug)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-info hover:underline">
                                    All {c.article_count} articles <ArrowRight className="size-3.5" />
                                </Link>
                            </section>
                        );
                    })}
                </div>
            )}
        </main>
    );
}
