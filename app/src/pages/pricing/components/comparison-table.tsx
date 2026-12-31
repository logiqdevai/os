import { Check, Info, Minus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { COMPARISON, PLANS, type Cell } from "../utils/pricing.data";

function CellValue({ value }: { value: Cell }) {
    if (value === true) {
        return (
            <span className="inline-grid size-5 place-items-center rounded-full bg-success-soft text-success" aria-label="Included">
                <Check className="size-3" strokeWidth={3} />
            </span>
        );
    }
    if (value === false) return <Minus className="inline size-4 text-[var(--ash)]" aria-label="Not included" />;
    return <span className="text-[13px] font-medium tabular-nums">{value}</span>;
}

/** Full feature-by-plan table. Scrolls sideways on phones; the plan header row sticks while scrolling the page. */
export function ComparisonTable() {
    return (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                    <tr className="border-b border-border">
                        <th className="w-[34%] px-5 py-4 text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Compare plans</th>
                        {PLANS.map((plan) => (
                            <th key={plan.key} className={cn("px-4 py-4 text-center text-[14px] font-semibold", plan.highlighted && "bg-primary/[0.06] text-primary")}>
                                {plan.name}
                            </th>
                        ))}
                    </tr>
                </thead>
                {COMPARISON.map((group) => (
                    <tbody key={group.title}>
                        <tr>
                            <th colSpan={PLANS.length + 1} className="bg-muted/50 px-5 py-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {group.title}
                            </th>
                        </tr>
                        {group.rows.map((row) => (
                            <tr key={row.label} className="border-t border-border/70 transition-colors hover:bg-muted/30">
                                <td className="px-5 py-3 text-[13.5px] text-body">
                                    <span className="inline-flex items-center gap-1.5">
                                        {row.label}
                                        {row.hint && (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={row.hint}>
                                                        <Info className="size-3.5" />
                                                    </button>
                                                </TooltipTrigger>
                                                <TooltipContent>{row.hint}</TooltipContent>
                                            </Tooltip>
                                        )}
                                    </span>
                                </td>
                                {PLANS.map((plan) => (
                                    <td key={plan.key} className={cn("px-4 py-3 text-center", plan.highlighted && "bg-primary/[0.06]")}>
                                        <CellValue value={row.values[plan.key]} />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}
