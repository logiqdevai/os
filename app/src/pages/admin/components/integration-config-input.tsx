import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { IntegrationFieldSpec } from "@/features/admin/integrations/interfaces/integrations.interfaces";

/** One non-secret field of a provider (registry: api/src/shared/constants/integration-providers.ts): select, number or text. */
export function IntegrationConfigInput({ id, field, value, disabled, onChange }: { id: string; field: IntegrationFieldSpec; value: string; disabled?: boolean; onChange: (value: string) => void }) {
    if (field.input === "select" && field.options?.length) {
        return (
            <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
                <SelectTrigger id={id} aria-label={field.label}><SelectValue placeholder={field.placeholder ?? "Select"} /></SelectTrigger>
                <SelectContent>{field.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
            </Select>
        );
    }
    return <Input id={id} type={field.input === "number" ? "number" : "text"} inputMode={field.input === "number" ? "numeric" : undefined} disabled={disabled} placeholder={field.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
}
