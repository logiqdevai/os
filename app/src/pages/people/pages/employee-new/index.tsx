import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Page, PageHeader } from "@/components/ui/page";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCandidates, useCreateEmployee, useEmployees } from "@/features/people/employees/hooks/use-employees";
import { employeeFormSchema, type EmployeeFormValues } from "@/features/people/employees/validation-schemas/employees.schema";
import type { CreateEmployeeDto, SeniorityLevel } from "@/features/people/employees/interfaces/employees.interfaces";
import {
    EmploymentStatusFormOptions, EmploymentTypeFormOptions, SeniorityFormOptions, WorkLocationFormOptions,
} from "@/config/constants/dropdowns/people/employee-form.options";
import { useSessionData } from "@/features/session/hooks/use-session";
import { personName } from "@/lib/format";
import { Panel } from "@/components/people/person";
import { Routes } from "@/routes/routes";
import { todayIso } from "@/lib/datetime-input";

const NONE = "__none";

/**
 * /people/new?membership= — create an HR record for an existing member (pre-selected from the member page) or a new hire
 * (pending member, invite from Admin). Picking a member prefills the work email (their sign-in email) and work phone
 * (their phone, when set) unless the field was typed in.
 * @perm employees.employees.create · @api POST /people/employees · GET /people/employees/candidates
 */
export default function NewEmployeePage() {
    const navigate = useNavigate();
    const session = useSessionData();
    const [params] = useSearchParams();
    const [memberSearch] = useState("");
    const candidates = useCandidates(memberSearch);
    const managers = useEmployees({ limit: 200, status: "ACTIVE,ONBOARDING,ON_LEAVE", order_by: "employee_number", order_direction: "asc" });
    const create = useCreateEmployee();
    const form = useForm<EmployeeFormValues>({
        resolver: zodResolver(employeeFormSchema),
        defaultValues: {
            source: "member", membership_id: params.get("membership") ?? "", email: "", first_name: "", last_name: "", job_title: "", seniority_level: NONE, employment_type: "FULL_TIME",
            employment_status: "ONBOARDING", work_location: "OFFICE", hire_date: todayIso(), probation_end_date: "", manager_employee_id: NONE,
            primary_branch_id: session?.active_organization?.default_branch_id ?? NONE, work_email: "", work_phone: "", weekly_capacity_hours: "40",
        },
    });
    const source = form.watch("source");
    const membershipId = form.watch("membership_id");

    // Prefill work contact from the picked member. A field is only replaced while it is empty or still holds the
    // previous member's prefill, so anything the person typed is kept.
    const prefilled = useRef<{ work_email: string; work_phone: string }>({ work_email: "", work_phone: "" });
    const picked = source === "member" ? candidates.data?.find((m) => m.id === membershipId) : undefined;
    useEffect(() => {
        if (!picked) return;
        const next = { work_email: picked.user.email ?? "", work_phone: picked.user.phone ?? "" };
        for (const field of ["work_email", "work_phone"] as const) {
            const current = form.getValues(field) ?? "";
            if (!current || current === prefilled.current[field]) form.setValue(field, next[field], { shouldDirty: true });
        }
        prefilled.current = next;
    }, [picked, form]);

    const submit = form.handleSubmit((v) => {
        const opt = (s?: string) => (s && s !== NONE ? s : undefined);
        const dto: CreateEmployeeDto = {
            ...(v.source === "member" ? { membership_id: v.membership_id } : { new_hire: { email: v.email!, first_name: v.first_name!, last_name: v.last_name! } }),
            job_title: v.job_title, seniority_level: opt(v.seniority_level) as SeniorityLevel | undefined, employment_type: v.employment_type, employment_status: v.employment_status,
            work_location: v.work_location, hire_date: opt(v.hire_date), probation_end_date: opt(v.probation_end_date), manager_employee_id: opt(v.manager_employee_id),
            primary_branch_id: opt(v.primary_branch_id), work_email: opt(v.work_email), work_phone: opt(v.work_phone),
            weekly_capacity_hours: v.weekly_capacity_hours ? Number(v.weekly_capacity_hours) : undefined,
        };
        create.mutate(dto, {
            onSuccess: (e) => navigate(Routes.people.employee(e.id)),
        });
    });

    const select = (name: keyof EmployeeFormValues, label: string, options: { id: string; label: string }[], allowNone?: string) => (
        <FormField control={form.control} name={name} render={({ field }) => (
            <FormItem>
                <FormLabel>{label}</FormLabel>
                <Select value={(field.value as string) ?? ""} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger aria-label={label}><SelectValue placeholder="Select…" /></SelectTrigger></FormControl>
                    <SelectContent>
                        {allowNone && <SelectItem value={NONE}>{allowNone}</SelectItem>}
                        {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                    </SelectContent>
                </Select>
                <FormMessage />
            </FormItem>
        )} />
    );
    const text = (name: keyof EmployeeFormValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <FormField control={form.control} name={name} render={({ field }) => (
            <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl><Input {...props} {...field} value={(field.value as string) ?? ""} /></FormControl>
                <FormMessage />
            </FormItem>
        )} />
    );

    return (
        <Page width="narrow">
            <PageHeader title="Add employee" description="Create the HR record. The employee number is allocated automatically." back={{ to: Routes.people.root, label: "Employees" }} />
            <Form {...form}>
                <form onSubmit={submit} className="space-y-4">
                    <Panel title="Person">
                        <Tabs value={source} onValueChange={(v) => form.setValue("source", v as "member" | "new")} className="mb-4">
                            <TabsList>
                                <TabsTrigger value="member">Existing member</TabsTrigger>
                                <TabsTrigger value="new">New hire</TabsTrigger>
                            </TabsList>
                        </Tabs>
                        {source === "member" ? (
                            <FormField control={form.control} name="membership_id" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Member</FormLabel>
                                    <Select value={field.value ?? ""} onValueChange={field.onChange}>
                                        <FormControl><SelectTrigger aria-label="Member"><SelectValue placeholder={candidates.isLoading ? "Loading…" : candidates.data?.length ? "Pick a member without an HR record" : "Every member already has a record"} /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            {candidates.data?.map((m) => <SelectItem key={m.id} value={m.id}>{personName(m.user)} · {m.user.email}{m.status === "INVITED" ? " (invited)" : ""}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        ) : (
                            <div className="grid gap-4 sm:grid-cols-2">
                                {text("first_name", "First name")}
                                {text("last_name", "Last name")}
                                <div className="sm:col-span-2">{text("email", "Email", { type: "email", placeholder: "name@company.com" })}</div>
                                <p className="text-xs text-muted-foreground sm:col-span-2">A pending member is created. Send the invitation from Admin → Members when they should get access.</p>
                            </div>
                        )}
                    </Panel>
                    <Panel title="Job">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="sm:col-span-2">{text("job_title", "Job title", { placeholder: "Senior Developer" })}</div>
                            {select("seniority_level", "Seniority", SeniorityFormOptions, "Not set")}
                            {select("employment_type", "Employment type", EmploymentTypeFormOptions)}
                            {select("employment_status", "Status", EmploymentStatusFormOptions)}
                            {select("work_location", "Work location", WorkLocationFormOptions)}
                            {select("manager_employee_id", "Manager", (managers.data?.data ?? []).map((m) => ({ id: m.id, label: `${m.name}${m.job_title ? ` · ${m.job_title}` : ""}` })), "No manager")}
                            {select("primary_branch_id", "Branch", (session?.branches ?? []).map((b) => ({ id: b.id, label: b.name })), "No branch")}
                            {text("hire_date", "Hire date", { type: "date" })}
                            {text("probation_end_date", "Probation ends", { type: "date" })}
                        </div>
                    </Panel>
                    <Panel title="Work contact & capacity">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {text("work_email", "Work email", { type: "email" })}
                            {text("work_phone", "Work phone")}
                            {text("weekly_capacity_hours", "Weekly hours", { type: "number", min: 0, max: 80, step: 0.5 })}
                        </div>
                    </Panel>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button type="button" variant="ghost" onClick={() => navigate(Routes.people.root)} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" loading={create.isPending}>Create employee</Button>
                    </div>
                </form>
            </Form>
        </Page>
    );
}
