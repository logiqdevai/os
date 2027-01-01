import { Link } from "react-router-dom";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BillingCycle, Plan } from "../utils/pricing.data";
import { Routes } from "@/routes/routes";

/** One plan column: name, price for the chosen billing cycle, call to action and what it includes. */
export function PlanCard({ plan, cycle }: { plan: Plan; cycle: BillingCycle }) {
    const price = plan.price ? plan.price[cycle] : null;
    const savings = plan.price && cycle === "yearly" ? (plan.price.monthly - plan.price.yearly) * 12 : 0;
    const href = plan.key === "enterprise" ? "mailto:sales@logiqdev.com?subject=Logiqdev%20OS%20Enterprise" : Routes.auth.signUp;

    return (
        <article
            className={cn(
                "relative flex flex-col rounded-2xl border bg-card p-6 transition-all duration-300",
                plan.highlighted
                    ? "border-primary shadow-xl ring-1 ring-primary/40 lg:-my-3 lg:py-9"
                    : "border-border hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-lg",
            )}
        >
            {plan.highlighted && (
                <>
                    <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_70%)]" />
                    <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11.5px] font-semibold text-primary-foreground shadow-md">
                        <Sparkles className="size-3" /> Most popular
                    </span>
                </>
            )}

            <div className="relative">
                <h3 className="text-[17px] font-semibold tracking-tight">{plan.name}</h3>
                <p className="mt-1.5 min-h-[40px] text-[13.5px] leading-relaxed text-muted-foreground">{plan.tagline}</p>

                <div className="mt-5 flex items-end gap-1.5">
                    <span className="text-[44px] font-semibold leading-none tracking-tight tabular-nums">
                        {price !== null ? `€${price}` : plan.priceLabel}
                    </span>
                    {price !== null && <span className="pb-1 text-[13px] text-muted-foreground">{plan.seatsNote}</span>}
                </div>
                <p className="mt-2 h-5 text-[12.5px] text-muted-foreground">
                    {price === null
                        ? plan.seatsNote
                        : savings > 0
                          ? <span className="font-medium text-success">Save €{savings} per user a year</span>
                          : "Billed monthly"}
                </p>

                <Button asChild size="lg" variant={plan.highlighted ? "default" : "outline"} className="group mt-6 w-full">
                    {plan.key === "enterprise" ? (
                        <a href={href}>
                            {plan.cta}
                            <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                        </a>
                    ) : (
                        <Link to={href}>
                            {plan.cta}
                            <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                        </Link>
                    )}
                </Button>
            </div>

            <div className="relative mt-7 border-t border-border pt-5">
                {plan.includesFrom && <p className="mb-3 text-[12.5px] font-medium text-foreground">{plan.includesFrom}</p>}
                <ul className="space-y-2.5">
                    {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-[13.5px] leading-snug">
                            <span className={cn("mt-px grid size-[18px] flex-none place-items-center rounded-full", plan.highlighted ? "bg-primary text-primary-foreground" : "bg-success-soft text-success")}>
                                <Check className="size-3" strokeWidth={3} />
                            </span>
                            <span className="text-body">{feature}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </article>
    );
}
