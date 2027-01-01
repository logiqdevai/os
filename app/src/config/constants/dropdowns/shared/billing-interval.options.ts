import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { BillingInterval } from "@/interfaces/billing/billing-interval.interface";

export const BillingIntervalOptions: DropdownOption<BillingInterval>[] = [
    { id: "MONTH", label: "Monthly" }, { id: "QUARTER", label: "Quarterly" }, { id: "YEAR", label: "Yearly" }, { id: "WEEK", label: "Weekly" }, { id: "DAY", label: "Daily" },
];
