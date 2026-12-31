import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { ComparisonTable } from "./components/comparison-table";
import { PlanCard } from "./components/plan-card";
import { TeamCalculator } from "./components/team-calculator";
import { ADD_ONS, ALWAYS_INCLUDED, FAQS, PLANS, type BillingCycle } from "./utils/pricing.data";

/** Keeps the page out of search engines: it is reachable only by its link. */
function useNoIndex() {
    useEffect(() => {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
        return () => meta.remove();
    }, []);
}

function SectionHeading({ eyebrow, title, blurb }: { eyebrow: string; title: string; blurb?: string }) {
    return (
        <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-primary">{eyebrow}</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">{title}</h2>
            {blurb && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{blurb}</p>}
        </div>
    );
}

/**
 * /pricing — hidden public page (not in any navigation, noindex): the proposed plans, limits and add-ons. No login, no
 * API. Data: ./utils/pricing.data.ts (source: the doc "Logiqdev OS pricing plans and billing features", linked from
 * docs/features/01 §56 and §105).
 * @states static
 */
export default function PricingPage() {
    usePageMetadata({ title: "Pricing" });
    useNoIndex();
    const signedIn = isLoggedIn(useAuthStore());
    const [cycle, setCycle] = useState<BillingCycle>("yearly");

    return (
        <div className="min-h-svh bg-background text-foreground">
            <header className="sticky top-0 z-20 border-b border-border bg-[var(--shell-bar)]/90 backdrop-blur">
                <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 md:px-6">
                    <span className="flex items-center gap-2.5 font-semibold">
                        <img src="/favicon.svg" alt="" className="size-8" />
                        Logiqdev OS
                    </span>
                    <span className="flex-1" />
                    <ThemeToggle />
                    <Button asChild size="sm" variant={signedIn ? "default" : "outline"} className="rounded-full">
                        <Link to={signedIn ? "/" : "/auth/sign-in"}>{signedIn ? "Open app" : "Sign in"}</Link>
                    </Button>
                </div>
            </header>

            <main>
                {/* Hero + plans */}
                <section className="relative overflow-hidden">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_70%)]" />
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[linear-gradient(to_right,var(--border-soft)_1px,transparent_1px),linear-gradient(to_bottom,var(--border-soft)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent)]" />

                    <div className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-14 md:px-6 md:pt-20">
                        <div className="text-center">
                            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[12.5px] font-medium text-muted-foreground shadow-sm">
                                <span className="size-1.5 rounded-full bg-success" />
                                Clients in your portal are always free
                            </span>
                            <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
                                One price for the whole agency.
                                <span className="text-muted-foreground"> Not 26 subscriptions.</span>
                            </h1>
                            <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-relaxed text-muted-foreground">
                                Sales, projects, contracts, invoices, people, support and chat in one workspace. Pay per person on your
                                team, start free, and try Pro for 14 days.
                            </p>

                            {/* Billing cycle */}
                            <div className="mt-9 inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-sm" role="radiogroup" aria-label="Billing cycle">
                                {(["monthly", "yearly"] as const).map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        role="radio"
                                        aria-checked={cycle === c}
                                        onClick={() => setCycle(c)}
                                        className={cn(
                                            "inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-medium transition-all",
                                            cycle === c ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                                        )}
                                    >
                                        {c === "monthly" ? "Monthly" : "Yearly"}
                                        {c === "yearly" && (
                                            <span className={cn("rounded-full px-1.5 py-px text-[10.5px] font-semibold", cycle === c ? "bg-primary-foreground/20" : "bg-success-soft text-success")}>
                                                2 months free
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="mt-14 grid items-start gap-5 md:grid-cols-2 lg:grid-cols-4">
                            {PLANS.map((plan) => <PlanCard key={plan.key} plan={plan} cycle={cycle} />)}
                        </div>
                        <p className="mt-6 text-center text-[12.5px] text-muted-foreground">Prices in euros per user per month, excluding VAT.</p>
                    </div>
                </section>

                {/* Always included */}
                <section className="border-y border-border bg-card">
                    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 md:px-6 lg:grid-cols-[1fr_2fr] lg:items-center">
                        <div>
                            <span className="grid size-11 place-items-center rounded-xl bg-success-soft text-success">
                                <ShieldCheck className="size-5" />
                            </span>
                            <h2 className="mt-4 text-2xl font-semibold tracking-tight">In every plan, Free too</h2>
                            <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">
                                Security and the basics are never a paid extra.
                            </p>
                        </div>
                        <ul className="grid gap-2.5 sm:grid-cols-2">
                            {ALWAYS_INCLUDED.map((item) => (
                                <li key={item} className="flex items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-3 text-[13.5px]">
                                    <span className="grid size-5 flex-none place-items-center rounded-full bg-success-soft text-success">
                                        <Check className="size-3" strokeWidth={3} />
                                    </span>
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* Calculator */}
                <section className="mx-auto w-full max-w-6xl px-4 py-20 md:px-6">
                    <SectionHeading eyebrow="Your cost" title="See what your team would pay" blurb="Pick your team size. The comparison uses the same billing cycle you chose above." />
                    <TeamCalculator cycle={cycle} />
                </section>

                {/* Compare */}
                <section className="mx-auto w-full max-w-6xl px-4 pb-20 md:px-6">
                    <SectionHeading eyebrow="Compare" title="Every plan, side by side" />
                    <ComparisonTable />
                </section>

                {/* Add-ons */}
                <section className="border-t border-border bg-muted/30">
                    <div className="mx-auto w-full max-w-6xl px-4 py-20 md:px-6">
                        <SectionHeading eyebrow="Add-ons" title="Add more when you need it" blurb="Add-ons work with any paid plan. You only pay for usage that has a real cost behind it." />
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            {ADD_ONS.map((addOn) => {
                                const Icon = addOn.icon;
                                return (
                                    <article key={addOn.name} className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-lg">
                                        <span className="grid size-10 place-items-center rounded-xl bg-accent text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                            <Icon className="size-[18px]" />
                                        </span>
                                        <h3 className="mt-4 text-[15px] font-semibold tracking-tight">{addOn.name}</h3>
                                        <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted-foreground">{addOn.description}</p>
                                        <p className="mt-4 text-[13px] font-semibold tabular-nums">{addOn.price}</p>
                                    </article>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* FAQ */}
                <section className="mx-auto w-full max-w-3xl px-4 py-20 md:px-6">
                    <SectionHeading eyebrow="Questions" title="Good to know" />
                    <Accordion type="single" collapsible className="rounded-2xl border border-border bg-card px-5">
                        {FAQS.map((faq, i) => (
                            <AccordionItem key={faq.q} value={`faq-${i}`} className={cn(i === FAQS.length - 1 && "border-b-0")}>
                                <AccordionTrigger className="text-[15px] hover:no-underline">{faq.q}</AccordionTrigger>
                                <AccordionContent className="text-[14px] leading-relaxed text-muted-foreground">{faq.a}</AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                </section>

                {/* Final call to action */}
                <section className="mx-auto w-full max-w-6xl px-4 pb-20 md:px-6">
                    <div className="relative overflow-hidden rounded-3xl border border-border bg-card px-6 py-14 text-center md:py-16">
                        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_50%_100%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_70%)]" />
                        <div className="relative">
                            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">Bring your whole agency into one workspace</h2>
                            <p className="mx-auto mt-3 max-w-xl text-[15px] text-muted-foreground">Start free with two people, or try every Pro feature for 14 days. No card needed.</p>
                            <div className="mt-8 flex flex-wrap justify-center gap-3">
                                <Button asChild size="lg" className="group px-6">
                                    <Link to="/auth/sign-up">
                                        Start for free <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                                    </Link>
                                </Button>
                                <Button asChild size="lg" variant="outline" className="px-6">
                                    <a href="mailto:sales@logiqdev.com?subject=Logiqdev%20OS%20Enterprise">Talk to us</a>
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <footer className="border-t border-border">
                <div className="mx-auto w-full max-w-6xl px-4 py-6 text-[12px] leading-relaxed text-muted-foreground md:px-6">
                    Prices are in euros and exclude VAT. Separate-app costs are USD list prices with yearly billing, from public pricing
                    pages and third-party guides checked in December 2026.
                </div>
            </footer>
        </div>
    );
}
