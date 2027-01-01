import type { PageRuleMode } from "@/features/support/interfaces/support.interfaces";

export const PageRuleModeOptions: { id: PageRuleMode; label: string }[] = [
    { id: "all", label: "Show on all pages" },
    { id: "only", label: "Show only on these pages" },
    { id: "except", label: "Show on all pages except these" },
];
