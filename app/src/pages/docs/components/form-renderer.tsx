import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { FormField } from "@/features/docs/interfaces/docs.interfaces";

export type Answers = Record<string, unknown>;

/** Layout entries carry no answer: section heading, step break (starts a new step) and separator line. */
export const LAYOUT_FIELD_TYPES: FormField["type"][] = ["SECTION", "PAGE_BREAK", "DIVIDER"];

export interface FormStep { title: string | null; description?: string; fields: FormField[] }
/**
 * Splits the visible fields into steps at each step break (PAGE_BREAK). Its label titles the step; a step with no
 * entries is dropped, so a break at the very start or two breaks in a row never show an empty page.
 */
export function splitSteps(fields: FormField[]): FormStep[] {
    const steps: FormStep[] = [{ title: null, fields: [] }];
    for (const f of fields) {
        if (f.visible === false) continue;
        if (f.type === "PAGE_BREAK") steps.push({ title: f.label, description: f.description, fields: [] });
        else steps[steps.length - 1].fields.push(f);
    }
    const kept = steps.filter((st) => st.fields.length > 0);
    return kept.length ? kept : [{ title: null, fields: [] }];
}

/** Validates answers against the field list (required, email, number, scale). Returns field-key → message. */
export function validateAnswers(fields: FormField[], answers: Answers) {
    const errors: Record<string, string> = {};
    for (const f of fields) {
        if (f.visible === false || LAYOUT_FIELD_TYPES.includes(f.type) || f.type === "FILE_UPLOAD" || f.type === "SIGNATURE") continue;
        const v = answers[f.key];
        const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length) || (f.type === "CHECKBOX" && v !== true && f.required);
        if (f.required && empty) { errors[f.key] = "Required"; continue; }
        if (empty) continue;
        if (f.type === "EMAIL" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) errors[f.key] = "Enter a valid email";
        if (f.type === "NUMBER" && Number.isNaN(Number(v))) errors[f.key] = "Enter a number";
    }
    return errors;
}

/**
 * Renders a custom form (internal fill page, public form, builder preview). Step breaks split it into steps with
 * Back / Next: each step is checked before moving on, and Submit shows on the last step. File and signature fields
 * are not supported yet.
 */
export function FormRenderer({ fields, onSubmit, pending, submitLabel = "Submit" }: { fields: FormField[]; onSubmit: (answers: Answers) => void; pending?: boolean; submitLabel?: string }) {
    const [answers, setAnswers] = useState<Answers>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [stepIdx, setStepIdx] = useState(0);
    const set = (key: string, v: unknown) => { setAnswers((a) => ({ ...a, [key]: v })); setErrors((e) => { const n = { ...e }; delete n[key]; return n; }); };
    const steps = splitSteps(fields);
    const current = Math.min(stepIdx, steps.length - 1);
    const step = steps[current];
    const last = current === steps.length - 1;
    const multi = steps.length > 1;
    const go = (to: number) => { setStepIdx(to); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); };

    return (
        <form
            className="space-y-6"
            onSubmit={(e) => {
                e.preventDefault();
                const errs = validateAnswers(step.fields, answers);
                setErrors(errs);
                if (Object.keys(errs).length) return;
                if (!last) { go(current + 1); return; }
                // Last step: check everything once more (answers of earlier steps may have been cleared).
                const all = validateAnswers(fields, answers);
                if (Object.keys(all).length) {
                    setErrors(all);
                    const bad = steps.findIndex((st) => st.fields.some((f) => all[f.key]));
                    if (bad >= 0 && bad !== current) go(bad);
                    return;
                }
                onSubmit(answers);
            }}
            noValidate
        >
            {multi && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Step {current + 1} of {steps.length}</span><span>{Math.round(((current + 1) / steps.length) * 100)}%</span></div>
                    <div className="flex gap-1" aria-hidden>{steps.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full", i <= current ? "bg-primary" : "bg-muted")} />)}</div>
                    {step.title && <div className="pt-1"><h2 className="text-base font-medium text-foreground">{step.title}</h2>{step.description && <p className="text-xs text-muted-foreground">{step.description}</p>}</div>}
                </div>
            )}
            {step.fields.map((f) => {
                const id = `field-${f.key}`;
                const err = errors[f.key];
                if (f.type === "DIVIDER") return <hr key={f.key} className="border-border" />;
                if (f.type === "SECTION") return <div key={f.key} className="border-b border-border pb-1 pt-2"><h2 className="text-[15px] font-medium text-foreground">{f.label}</h2>{f.description && <p className="text-xs text-muted-foreground">{f.description}</p>}</div>;
                const label = <Label htmlFor={id} className="text-[13px]">{f.label}{f.required && <span className="text-danger"> *</span>}</Label>;
                const help = f.description && <p className="text-xs text-muted-foreground">{f.description}</p>;
                const v = answers[f.key];
                let control: ReactNode;
                switch (f.type) {
                    case "LONG_TEXT":
                        control = <Textarea id={id} rows={4} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />;
                        break;
                    case "NUMBER":
                        control = <Input id={id} inputMode="decimal" value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value === "" ? undefined : e.target.value)} aria-invalid={!!err} />;
                        break;
                    case "EMAIL":
                        control = <Input id={id} type="email" value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />;
                        break;
                    case "DATE":
                        control = <Input id={id} type="date" value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />;
                        break;
                    case "SINGLE_CHOICE":
                        control = (
                            <RadioGroup id={id} value={String(v ?? "")} onValueChange={(x) => set(f.key, x)} className="space-y-1">
                                {f.options?.map((o) => <label key={o.value} className="flex items-center gap-2 text-[13px]"><RadioGroupItem value={o.value} /> {o.label}</label>)}
                            </RadioGroup>
                        );
                        break;
                    case "MULTI_CHOICE": {
                        const list = Array.isArray(v) ? (v as string[]) : [];
                        control = (
                            <div id={id} className="space-y-1">
                                {f.options?.map((o) => (
                                    <label key={o.value} className="flex items-center gap-2 text-[13px]">
                                        <Checkbox checked={list.includes(o.value)} onCheckedChange={(c) => set(f.key, c ? [...list, o.value] : list.filter((x) => x !== o.value))} /> {o.label}
                                    </label>
                                ))}
                            </div>
                        );
                        break;
                    }
                    case "CHECKBOX":
                        return (
                            <div key={f.key} className="space-y-1">
                                <label className="flex items-start gap-2 text-[13px]"><Checkbox id={id} checked={v === true} onCheckedChange={(c) => set(f.key, c === true)} className="mt-0.5" /> <span>{f.label}{f.required && <span className="text-danger"> *</span>}</span></label>
                                {help}
                                {err && <p className="text-xs text-danger">{err}</p>}
                            </div>
                        );
                    case "SCALE": {
                        const min = f.scale?.min ?? 1;
                        const max = f.scale?.max ?? 5;
                        control = (
                            <div id={id} className="space-y-1">
                                <div className="flex flex-wrap gap-1.5">
                                    {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                                        <Button key={n} type="button" size="sm" variant={v === n ? "default" : "outline"} className="min-w-9" onClick={() => set(f.key, n)} aria-pressed={v === n}>{n}</Button>
                                    ))}
                                </div>
                                {(f.scale?.min_label || f.scale?.max_label) && <div className="flex justify-between text-xs text-muted-foreground"><span>{f.scale?.min_label}</span><span>{f.scale?.max_label}</span></div>}
                            </div>
                        );
                        break;
                    }
                    case "FILE_UPLOAD":
                    case "SIGNATURE":
                        control = <p className="text-xs text-muted-foreground">This field type cannot be filled here yet.</p>;
                        break;
                    default:
                        control = <Input id={id} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />;
                }
                return (
                    <div key={f.key} className={cn("space-y-1.5")}>
                        {label}
                        {help}
                        {control}
                        {err && <p className="text-xs text-danger">{err}</p>}
                    </div>
                );
            })}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                {multi && current > 0 && <Button type="button" variant="outline" onClick={() => { setErrors({}); go(current - 1); }} className="w-full sm:w-auto"><ArrowLeft /> Back</Button>}
                {last
                    ? <Button type="submit" loading={pending} className="w-full sm:w-auto">{submitLabel}</Button>
                    : <Button type="submit" className="w-full sm:w-auto">Next <ArrowRight /></Button>}
            </div>
        </form>
    );
}
