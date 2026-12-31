import { useState } from "react";
import { Minus, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PLANS, STACK_COMPARISON, type BillingCycle } from "../utils/pricing.data";

const MIN = 1;
const MAX = 200;
const eur = (n: number) => `€${n.toLocaleString("en-US")}`;

/** Team-size stepper: monthly total per paid plan for that many users, beside the separate-apps cost for 5 and 10. */
export function TeamCalculator({ cycle }: { cycle: BillingCycle }) {
    const [team, setTeam] = useState(10);
    const set = (n: number) => setTeam(Math.min(MAX, Math.max(MIN, Math.round(n) || MIN)));
    const paid = PLANS.filter((p) => p.price);

    return (
        <div className="grid overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[1.15fr_1fr]">
            <div className="p-6 md:p-8">
                <span className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    <Users className="size-3.5" /> Your team
                </span>
                <div className="mt-4 flex items-center gap-3">
                    <Button variant="outline" size="icon" onClick={() => set(team - 1)} disabled={team <= MIN} aria-label="Fewer users">
                        <Minus />
                    </Button>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={MIN}
                        max={MAX}
                        value={team}
                        onChange={(e) => set(Number(e.target.value))}
                        aria-label="Number of users"
                        className="w-24 rounded-xl border border-border bg-background py-2 text-center text-3xl font-semibold tabular-nums tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <Button variant="outline" size="icon" onClick={() => set(team + 1)} disabled={team >= MAX} aria-label="More users">
                        <Plus />
                    </Button>
                    <span className="text-[14px] text-muted-foreground">people on your team</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {[3, 5, 10, 25, 50].map((n) => (
                        <button
                            key={n}
                            type="button"
                            onClick={() => set(n)}
                            className={cn(
                                "rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors",
                                team === n ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-[var(--border-strong)] hover:text-foreground",
                            )}
                        >
                            {n}
                        </button>
                    ))}
                </div>

                <div className="mt-7 grid gap-3 sm:grid-cols-2">
                    {paid.map((plan) => {
                        const perUser = plan.price![cycle];
                        return (
                            <div key={plan.key} className={cn("rounded-xl border p-4", plan.highlighted ? "border-primary/50 bg-primary/[0.05]" : "border-border bg-background")}>
                                <p className="text-[13px] font-medium text-muted-foreground">{plan.name}</p>
                                <p className="mt-1 text-[28px] font-semibold leading-tight tracking-tight tabular-nums">
                                    {eur(perUser * team)}
                                    <span className="ml-1 text-[13px] font-normal text-muted-foreground">/ month</span>
                                </p>
                                <p className="mt-0.5 text-[12px] text-muted-foreground">
                                    {team} × {eur(perUser)} · {cycle === "yearly" ? `${eur(perUser * team * 12)} a year` : "billed monthly"}
                                </p>
                            </div>
                        );
                    })}
                </div>
                <p className="mt-4 text-[12.5px] text-muted-foreground">Clients in your portal are not counted. Prices exclude VAT.</p>
            </div>

            <div className="relative border-t border-border bg-muted/40 p-6 md:p-8 lg:border-l lg:border-t-0">
                <h3 className="text-[17px] font-semibold tracking-tight">Instead of 26 separate apps</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                    CRM, proposals, e-signature, projects, chat, support, invoicing, HR, docs, files, design and more, each billed on its own.
                </p>
                <div className="mt-6 space-y-4">
                    {STACK_COMPARISON.map((row) => {
                        const pro = PLANS.find((p) => p.key === "pro")!.price![cycle] * row.team;
                        const pct = Math.max(4, Math.round((pro / row.stackUsd) * 100));
                        return (
                            <div key={row.team}>
                                <p className="text-[13px] font-medium">{row.team}-person agency</p>
                                <div className="mt-2 space-y-1.5">
                                    <div className="flex items-center gap-3">
                                        <div className="h-2.5 flex-1 rounded-full bg-[var(--ash)]/40" />
                                        <span className="w-28 text-right text-[12.5px] tabular-nums text-muted-foreground">≈ ${row.stackUsd.toLocaleString("en-US")} / mo</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="h-2.5 flex-1">
                                            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                                        </div>
                                        <span className="w-28 text-right text-[12.5px] font-semibold tabular-nums">{eur(pro)} / mo</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="mt-5 flex flex-wrap gap-4 text-[12px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--ash)]/60" /> Separate apps (USD list prices)</span>
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" /> Logiqdev OS Pro</span>
                </div>
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
                    Separate-app totals count only the seats each tool really needs, with yearly billing, checked December 2026.
                </p>
            </div>
        </div>
    );
}
