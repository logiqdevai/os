import { Badge } from "@/components/ui/badge";
import type { Replacement } from "../utils/replacements.data";
import { BrandLogo } from "./brand-logo";

/** One of our modules and the two market products it replaces. */
export function ReplacementCard({ item }: { item: Replacement }) {
    const Icon = item.icon;
    return (
        <article className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-lg">
            <div className="flex items-start gap-3">
                <span className="grid size-10 flex-none place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                    <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold tracking-tight">{item.module}</h3>
                        {item.comingSoon && <Badge variant="violet">Coming soon</Badge>}
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{item.summary}</p>
                </div>
            </div>

            <div className="mt-5 border-t border-border pt-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Replaces</p>
                <ul className="mt-2.5 grid grid-cols-2 gap-2">
                    {item.replaces.map((app) => (
                        <li key={app.name} className="flex min-w-0 items-center gap-2.5 rounded-xl bg-muted/60 p-1.5 pr-2.5">
                            <BrandLogo app={app} size="sm" />
                            <span className="line-clamp-2 text-[13px] font-medium leading-tight">{app.name}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </article>
    );
}
