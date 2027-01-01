import { Link, useParams } from "react-router-dom";
import { BookOpen, ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorStatus } from "@/lib/api-error";
import { useGuideCategory } from "@/features/guide/hooks/use-guide";
import { guideIcon } from "../components/guide-icons";
import { Routes } from "@/routes/routes";

/**
 * /guide/:category — the articles of one Guide category (public).
 * @api GET /guide/categories/:slug
 * @states loading · not found · error · list
 */
export default function GuideCategoryPage() {
    const { category: slug } = useParams();
    const category = useGuideCategory(slug);
    usePageMetadata({ title: category.data ? `${category.data.title} · Guide` : "Guide" });

    if (category.isLoading) {
        return <main className="mx-auto w-full max-w-3xl space-y-3 px-4 py-10">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</main>;
    }
    if (category.error || !category.data) {
        return (
            <main className="mx-auto w-full max-w-3xl px-4 py-10">
                {getApiErrorStatus(category.error) === 404 ? (
                    <EmptyState icon={BookOpen} title="Category not found" description="It may have been renamed." action={<Link className="text-info hover:underline" to={Routes.guide.root}>Back to the Guide</Link>} />
                ) : (
                    <ErrorState error={category.error} onRetry={() => category.refetch()} />
                )}
            </main>
        );
    }
    const c = category.data;
    const Icon = guideIcon(c.icon);
    return (
        <main className="mx-auto w-full max-w-3xl px-4 py-8 md:py-12">
            <nav className="mb-6 flex items-center gap-1 text-[13px] text-muted-foreground" aria-label="Breadcrumb">
                <Link to={Routes.guide.root} className="hover:text-foreground">Guide</Link>
                <ChevronRight className="size-3.5" />
                <span className="text-foreground">{c.title}</span>
            </nav>
            <header className="mb-8 flex items-start gap-4">
                <span className="grid size-12 flex-none place-items-center rounded-xl bg-secondary"><Icon className="size-6" /></span>
                <div>
                    <h1 className="text-2xl font-semibold md:text-3xl">{c.title}</h1>
                    <p className="mt-1 text-[15px] text-muted-foreground">{c.description}</p>
                    <a href={Routes.guide.articleLlms(c.slug)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[12.5px] text-muted-foreground hover:text-foreground hover:underline">llms.txt</a>
                </div>
            </header>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {c.articles.map((a) => (
                    <li key={a.slug}>
                        <Link to={a.path} className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-secondary/60">
                            <span className="min-w-0 flex-1">
                                <span className="block font-medium">{a.title}</span>
                                <span className="block text-[13px] text-muted-foreground">{a.summary}</span>
                            </span>
                            <ChevronRight className="size-4 flex-none text-ash" />
                        </Link>
                    </li>
                ))}
            </ul>
        </main>
    );
}
