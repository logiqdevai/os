import { ProviderLogo } from "@/components/integrations/provider-logo";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PasswordInput } from "@/components/ui/password-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateIntegration } from "@/features/admin/integrations/hooks/use-integrations";
import type { IntegrationMode, IntegrationProviderSpec } from "@/features/admin/integrations/interfaces/integrations.interfaces";
import { IntegrationCategoryFormOptions, IntegrationModeFormOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { IntegrationConfigInput } from "@/pages/admin/components/integration-config-input";
import { Routes } from "@/routes/routes";

/**
 * Connect a provider with the organization's own credentials. Fields come from the provider registry
 * (api/src/shared/constants/integration-providers.ts). Secrets are write-only.
 * Default switch: the first connection of a category always becomes its default (shown, locked on); when the category
 * already has a default it starts off, so connecting a second provider never takes over silently. Hidden for providers
 * that can never be the default (TypeSafe).
 */
export function ConnectIntegrationDialog({ spec, defaults = [], onClose }: { spec: IntegrationProviderSpec | null; /** The organization's current default connections (one per category and mode). */ defaults?: { name: string; category: string; mode: IntegrationMode }[]; onClose: () => void }) {
    const navigate = useNavigate();
    const create = useCreateIntegration();
    const [name, setName] = useState("");
    const [mode, setMode] = useState<IntegrationMode>("LIVE");
    const [values, setValues] = useState<Record<string, string>>({});
    const [makeDefault, setMakeDefault] = useState(false);

    useEffect(() => {
        if (spec) {
            setName(spec.label); setMode("LIVE"); setMakeDefault(false);
            // Config fields with a default (e.g. OpenAI default model "gpt-6-luna") start prefilled.
            setValues(Object.fromEntries(spec.config.filter((f) => f.default_value).map((f) => [f.key, f.default_value as string])));
        }
    }, [spec]);
    // Defaults are per category and mode: the switch follows the mode chosen above.
    const currentDefault = spec ? defaults.find((d) => d.category === spec.category && d.mode === mode)?.name ?? null : null;

    const missing = useMemo(() => (spec ? [...spec.secrets, ...spec.config].filter((f) => f.required && !values[f.key]?.trim()).map((f) => f.label) : []), [spec, values]);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!spec || missing.length || name.trim().length < 2) return;
        const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => values[k]?.trim()).map((k) => [k, values[k].trim()]));
        create.mutate(
            { provider: spec.provider, name: name.trim(), mode, secrets: pick(spec.secrets.map((f) => f.key)), config: pick(spec.config.map((f) => f.key)), make_default: spec.canBeDefault !== false && (!currentDefault || makeDefault) },
            {
                // No toast: the integration page shows the status (and the verification error, if any).
                onSuccess: (row) => {
                    onClose();
                    navigate(Routes.admin.integration(row.id));
                },
            }
        );
    };

    const field = (f: IntegrationProviderSpec["secrets"][number], secret: boolean) => (
        <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`f-${f.key}`}>{f.label}{!f.required && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}</Label>
            {secret ? (
                <PasswordInput id={`f-${f.key}`} autoComplete="off" placeholder={f.placeholder} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
            ) : (
                <IntegrationConfigInput id={`f-${f.key}`} field={f} value={values[f.key] ?? ""} onChange={(val) => setValues((v) => ({ ...v, [f.key]: val }))} />
            )}
            {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
        </div>
    );

    return (
        <Dialog open={!!spec} onOpenChange={(o) => !o && !create.isPending && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                {spec && (
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2.5"><ProviderLogo provider={spec.provider} size="sm" />Connect {spec.label}</DialogTitle>
                            <DialogDescription>
                                {spec.description} Your keys are encrypted and never shown again — only a short hint.
                                {spec.docsUrl && <a href={spec.docsUrl} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-foreground underline-offset-4 hover:underline">Get a key <ExternalLink className="size-3" /></a>}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                            <div className="space-y-1.5">
                                <Label htmlFor="int-name">Name</Label>
                                <Input id="int-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
                            </div>
                            {spec.hasTestMode && (
                                <div className="space-y-1.5">
                                    <Label>Mode</Label>
                                    <Select value={mode} onValueChange={(v) => setMode(v as IntegrationMode)}>
                                        <SelectTrigger aria-label="Mode"><SelectValue /></SelectTrigger>
                                        <SelectContent>{IntegrationModeFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                        <div className="space-y-3 rounded-md border border-border p-3">
                            <div className="text-xs font-medium text-muted-foreground">Secrets</div>
                            {spec.secrets.map((f) => field(f, true))}
                        </div>
                        {spec.config.length > 0 && <div className="space-y-3">{spec.config.map((f) => field(f, false))}</div>}
                        {spec.canBeDefault !== false && (
                            <label className="flex items-center justify-between gap-3 text-[13px] text-foreground">
                                <span>
                                    Use as the default {getDropdownOptionLabel(IntegrationCategoryFormOptions, spec.category)} connection
                                    <span className="block text-xs text-muted-foreground">
                                        {currentDefault ? `Off: "${currentDefault}" stays the default.` : "It is your first one, so it becomes the default."}
                                    </span>
                                </span>
                                <Switch checked={!currentDefault || makeDefault} disabled={!currentDefault} onCheckedChange={setMakeDefault} aria-label="Make default" />
                            </label>
                        )}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
                            <Button type="submit" loading={create.isPending} disabled={missing.length > 0 || name.trim().length < 2}>Connect & verify</Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
