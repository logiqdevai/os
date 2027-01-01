import { AlertTriangle } from "lucide-react";

export function WarningNote({ children }: { children: React.ReactNode }) {
    return <div className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-[13px] text-warning"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><div>{children}</div></div>;
}
