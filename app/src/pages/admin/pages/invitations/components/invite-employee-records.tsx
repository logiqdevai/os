import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Contact, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateEmployee } from "@/features/people/employees/hooks/use-employees";
import { PeoplePaths } from "@/pages/people/paths";

/** Guess a name from the address ("ana.papadopoulou@…" → Ana / Papadopoulou) to save typing; always editable. */
function nameFromEmail(email: string) {
    const [first = "", ...rest] = email.split("@")[0].split(/[._-]+/).filter(Boolean);
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return { first_name: cap(first), last_name: cap(rest.join(" ")) };
}

/**
 * Invite flow, next step: create the People (HR) record for each invited person right away. The record is linked to a
 * pending member that the person claims when they accept the invitation.
 * @perm employees.employees.create (module EMPLOYEES) · @api POST /people/employees (new_hire)
 */
export function InviteEmployeeRecords({ emails }: { emails: string[] }) {
    return (
        <div className="space-y-2 rounded-lg border border-border bg-card p-3">
            <div>
                <h3 className="text-[13px] font-medium text-foreground">Employee records</h3>
                <p className="text-xs text-muted-foreground">Optional: add them to People now so HR details, leave and capacity are ready when they join.</p>
            </div>
            <ul className="divide-y divide-border-soft">
                {emails.map((email) => <EmployeeRow key={email} email={email} />)}
            </ul>
        </div>
    );
}

function EmployeeRow({ email }: { email: string }) {
    const create = useCreateEmployee();
    const [open, setOpen] = useState(false);
    const [values, setValues] = useState(() => ({ ...nameFromEmail(email), job_title: "" }));
    const createdId = create.data?.id;
    const valid = values.first_name.trim() && values.last_name.trim();

    const submit = () => {
        if (!valid) return;
        create.mutate({
            new_hire: { email, first_name: values.first_name.trim(), last_name: values.last_name.trim() },
            ...(values.job_title.trim() && { job_title: values.job_title.trim() }),
            employment_status: "ONBOARDING",
        });
    };

    return (
        <li className="space-y-2 py-2">
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{email}</span>
                {createdId ? (
                    <Button asChild size="sm" variant="ghost">
                        <Link to={PeoplePaths.employee(createdId)}><Check className="text-success" /> <Contact /> View employee</Link>
                    </Button>
                ) : (
                    !open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}><UserPlus /> Create employee</Button>
                )}
            </div>
            {open && !createdId && (
                <div className="grid gap-2 sm:grid-cols-3">
                    <Input value={values.first_name} onChange={(e) => setValues({ ...values, first_name: e.target.value })} placeholder="First name" aria-label={`First name of ${email}`} />
                    <Input value={values.last_name} onChange={(e) => setValues({ ...values, last_name: e.target.value })} placeholder="Last name" aria-label={`Last name of ${email}`} />
                    <Input value={values.job_title} onChange={(e) => setValues({ ...values, job_title: e.target.value })} placeholder="Job title (optional)" aria-label={`Job title of ${email}`} />
                    <div className="flex justify-end gap-2 sm:col-span-3">
                        <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={create.isPending}>Cancel</Button>
                        <Button size="sm" onClick={submit} loading={create.isPending} disabled={!valid}>Create employee</Button>
                    </div>
                </div>
            )}
        </li>
    );
}
