import { useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { toast } from "@/hooks/use-toast";
import { useUpdateEmployee, useUpdateMyProfile } from "@/features/people/employees/hooks/use-employees";
import type { EmployeeDetail, UpdateEmployeeDto, UpdateOwnProfileDto, WorkLocation } from "@/features/people/employees/interfaces/employees.interfaces";
import { WorkLocationFormOptions } from "@/config/constants/dropdowns/people/employee-form.options";

/**
 * Edit employee profile.
 * - mode "hr": PATCH /people/employees/:id (employees.employees.update). Personal fields other than the legal name need
 *   employees.personal_data.manage; without it they are not shown (the API refuses them with personal_data_forbidden).
 * - mode "self": PATCH /people/me (employees.profile.update_own). Only self-service fields; the API applies the change or
 *   creates an EmployeeProfileChangeRequest when HR settings require approval.
 * Only changed fields are sent; an emptied field is sent as null (cleared). @audit employee.updated / employee_change_request.submitted
 */
export function EditProfileDialog({ open, onOpenChange, employee: e, mode, canEditPersonal }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    employee: EmployeeDetail;
    mode: "hr" | "self";
    canEditPersonal: boolean;
}) {
    const updateHr = useUpdateEmployee();
    const updateSelf = useUpdateMyProfile();
    const initial = useMemo(() => toForm(e), [e]);
    const [v, setV] = useState<FormState>(initial);
    const [note, setNote] = useState("");
    const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
    useEffect(() => { if (open) { setV(initial); setNote(""); setErrors({}); } }, [open, initial]);

    const hr = mode === "hr";
    // Own record always shows personal data; for someone else it follows the read restriction and the manage permission.
    const showPersonal = hr ? canEditPersonal && !e.restricted_fields.includes("date_of_birth") : true;
    const set = <K extends keyof FormState>(k: K, val: FormState[K]) => setV((p) => ({ ...p, [k]: val }));
    const pending = updateHr.isPending || updateSelf.isPending;

    const text = (k: TextKey, label: string, props: { type?: string; placeholder?: string; maxLength?: number } = {}) => (
        <div className="space-y-1.5">
            <Label htmlFor={`ep-${k}`}>{label}</Label>
            <Input id={`ep-${k}`} value={v[k]} onChange={(ev) => set(k, ev.target.value)} aria-invalid={!!errors[k]} {...props} />
            {errors[k] && <p className="text-xs text-danger">{errors[k]}</p>}
        </div>
    );

    const save = () => {
        const errs = validate(v, hr, showPersonal);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const allowed: (keyof FormState)[] = hr ? [...HR_FIELDS, ...(showPersonal ? PERSONAL_FIELDS : [])] : SELF_FIELDS;
        const changes = diff(initial, v, allowed);
        if (!Object.keys(changes).length) return onOpenChange(false);
        if (hr) {
            // Optimistic: the profile shows the new values at once and rolls back if the API refuses.
            updateHr.mutate({ id: e.id, ...(changes as UpdateEmployeeDto) });
            onOpenChange(false);
            return;
        }
        updateSelf.mutate({ ...(changes as UpdateOwnProfileDto), employee_note: note.trim() || undefined }, {
            onSuccess: (res) => {
                if (!res.applied) toast({ title: "Sent to HR for approval", description: "Your profile changes are applied once HR approves them." });
                onOpenChange(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{hr ? `Edit ${e.name}` : "Edit my profile"}</DialogTitle>
                    <DialogDescription>
                        {hr ? "Job title, department, manager and branch change through Change position on the Job tab." : "Some changes may need HR approval before they apply."}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-6">
                    <Section title="Name">
                        {text("preferred_name", "Preferred name", { maxLength: 120 })}
                        {hr && text("legal_first_name", "Legal first name", { maxLength: 120 })}
                        {hr && text("legal_last_name", "Legal last name", { maxLength: 120 })}
                    </Section>
                    <Section title="Work contact">
                        {hr && text("work_email", "Work email", { type: "email" })}
                        {text("work_phone", "Work phone", { maxLength: 40 })}
                        {hr && (
                            <div className="space-y-1.5">
                                <Label>Work location</Label>
                                <Select value={v.work_location} onValueChange={(x) => set("work_location", x as WorkLocation)}>
                                    <SelectTrigger aria-label="Work location"><SelectValue /></SelectTrigger>
                                    <SelectContent>{WorkLocationFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label htmlFor="ep-timezone">Timezone</Label>
                            <TimezoneSelect id="ep-timezone" value={v.timezone} onChange={(z) => set("timezone", z)} emptyLabel="Not set" />
                        </div>
                    </Section>
                    {showPersonal && (
                        <Section title="Personal">
                            {hr && text("date_of_birth", "Date of birth", { type: "date" })}
                            {text("gender", "Gender", { maxLength: 40 })}
                            {text("nationality", "Nationality", { maxLength: 80 })}
                            {text("personal_email", "Personal email", { type: "email" })}
                            {text("personal_phone", "Personal phone", { maxLength: 40 })}
                        </Section>
                    )}
                    {hr && (
                        <Section title="Employment">
                            {text("hire_date", "Hire date", { type: "date" })}
                            {text("probation_end_date", "Probation ends", { type: "date" })}
                            {text("contract_end_date", "Contract ends", { type: "date" })}
                            {text("notice_period_days", "Notice period (days)", { type: "number" })}
                            {text("weekly_capacity_hours", "Weekly capacity (hours)", { type: "number" })}
                            <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 sm:col-span-2">
                                <div>
                                    <Label htmlFor="ep-dir">Visible in directory</Label>
                                    <p className="text-xs text-muted-foreground">Colleagues can find this person in the people directory.</p>
                                </div>
                                <Switch id="ep-dir" checked={v.directory_visible} onCheckedChange={(c) => set("directory_visible", c)} />
                            </div>
                        </Section>
                    )}
                    <div className="space-y-1.5">
                        <Label htmlFor="ep-bio">Bio</Label>
                        <Textarea id="ep-bio" value={v.bio} onChange={(ev) => set("bio", ev.target.value)} rows={4} maxLength={4000} />
                    </div>
                    {!hr && (
                        <div className="space-y-1.5">
                            <Label htmlFor="ep-note">Note to HR</Label>
                            <Input id="ep-note" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={1000} placeholder="Only used when the change needs approval" />
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                    <Button onClick={save} loading={pending}>Save</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset className="space-y-3">
            <legend className="text-[13px] font-medium text-foreground">{title}</legend>
            <div className="grid gap-4 sm:grid-cols-2">{children}</div>
        </fieldset>
    );
}

// ------------------------------------------------------------------ form model

const TEXT_KEYS = [
    "preferred_name", "legal_first_name", "legal_last_name", "work_email", "work_phone", "timezone", "date_of_birth", "gender", "nationality",
    "personal_email", "personal_phone", "hire_date", "probation_end_date", "contract_end_date", "notice_period_days", "weekly_capacity_hours", "bio",
] as const;
type TextKey = (typeof TEXT_KEYS)[number];
type FormState = Record<TextKey, string> & { work_location: WorkLocation; directory_visible: boolean };

const HR_FIELDS: (keyof FormState)[] = [
    "preferred_name", "legal_first_name", "legal_last_name", "work_email", "work_phone", "work_location", "timezone", "hire_date", "probation_end_date",
    "contract_end_date", "notice_period_days", "weekly_capacity_hours", "directory_visible", "bio",
];
const PERSONAL_FIELDS: (keyof FormState)[] = ["date_of_birth", "gender", "nationality", "personal_email", "personal_phone"];
/** Mirrors SELF_SERVICE_FIELDS in the API (the organization may narrow it; the API names any refused field). */
const SELF_FIELDS: (keyof FormState)[] = ["preferred_name", "work_phone", "timezone", "gender", "nationality", "personal_email", "personal_phone", "bio"];
const NUMBER_FIELDS = new Set<keyof FormState>(["notice_period_days", "weekly_capacity_hours"]);

const day = (s: string | null | undefined) => (s ? s.slice(0, 10) : "");

function toForm(e: EmployeeDetail): FormState {
    return {
        preferred_name: e.preferred_name ?? "", legal_first_name: e.legal_first_name ?? "", legal_last_name: e.legal_last_name ?? "",
        work_email: e.work_email ?? "", work_phone: e.work_phone ?? "", work_location: e.work_location, timezone: e.timezone ?? "",
        date_of_birth: day(e.date_of_birth), gender: e.gender ?? "", nationality: e.nationality ?? "", personal_email: e.personal_email ?? "", personal_phone: e.personal_phone ?? "",
        hire_date: day(e.hire_date), probation_end_date: day(e.probation_end_date), contract_end_date: day(e.contract_end_date),
        notice_period_days: e.notice_period_days != null ? String(e.notice_period_days) : "",
        weekly_capacity_hours: e.weekly_capacity_hours != null ? String(Number(e.weekly_capacity_hours)) : "",
        directory_visible: e.directory_visible, bio: e.bio ?? "",
    };
}

/** Changed fields only; an emptied text field becomes null so the API clears it. */
function diff(before: FormState, after: FormState, keys: (keyof FormState)[]) {
    const out: Record<string, unknown> = {};
    for (const k of keys) {
        const a = after[k], b = before[k];
        if (typeof a === "string" ? a.trim() === String(b).trim() : a === b) continue;
        if (typeof a !== "string") out[k] = a;
        else if (!a.trim()) out[k] = null;
        else out[k] = NUMBER_FIELDS.has(k) ? Number(a) : a.trim();
    }
    return out;
}

const email = z.string().email();
function validate(v: FormState, hr: boolean, personal: boolean) {
    const errs: Partial<Record<keyof FormState, string>> = {};
    if (hr && v.work_email.trim() && !email.safeParse(v.work_email.trim()).success) errs.work_email = "Enter a valid email";
    if (personal && v.personal_email.trim() && !email.safeParse(v.personal_email.trim()).success) errs.personal_email = "Enter a valid email";
    if (hr) {
        const n = (s: string) => Number(s);
        if (v.notice_period_days && (!Number.isInteger(n(v.notice_period_days)) || n(v.notice_period_days) < 0 || n(v.notice_period_days) > 365)) errs.notice_period_days = "0–365 whole days";
        if (v.weekly_capacity_hours && (Number.isNaN(n(v.weekly_capacity_hours)) || n(v.weekly_capacity_hours) < 0 || n(v.weekly_capacity_hours) > 80)) errs.weekly_capacity_hours = "0–80 hours";
    }
    return errs;
}
