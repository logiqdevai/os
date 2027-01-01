import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useAccountDeletionPreview, useDeleteAccount } from "@/features/session/hooks/use-session";
import type { AccountDeletionReason } from "@/features/session/interfaces/session.interfaces";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { AccountDeletionOutcomeOptions, AccountDeletionReasonOptions } from "@/config/constants/dropdowns/account/account-deletion.options";
import { deleteAccountSchema, type DeleteAccountFormValues } from "@/features/session/validation-schemas/session.schema";

/**
 * Danger zone of Settings → Profile: delete your own account (01 §127).
 * @api GET /auth/me/deletion (what happens to each organization) · DELETE /auth/me
 * @perm self-service, the signed-in user only
 * @audit user.account_deleted (each organization left), organization.deletion_requested (each organization removed with it)
 */
export function DeleteAccountSection() {
    const [open, setOpen] = useState(false);
    return (
        <Section title="Delete account" description="Delete your account and sign out everywhere. This cannot be undone.">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/40 bg-card p-4">
                <p className="max-w-prose text-sm text-muted-foreground">
                    Organizations where you are the only member are removed with all their data and files. In the others you leave, and your work stays as "Deleted user".
                </p>
                <Button variant="destructive" onClick={() => setOpen(true)}><Trash2 /> Delete account</Button>
            </div>
            <DeleteAccountDialog open={open} onOpenChange={setOpen} />
        </Section>
    );
}

function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const preview = useAccountDeletionPreview(open);
    const remove = useDeleteAccount();
    const form = useForm<DeleteAccountFormValues>({
        resolver: zodResolver(deleteAccountSchema),
        defaultValues: { reasons: [], other_reason: "", password: "", confirm_email: "", requires_password: false, email: "" },
    });
    const reasons = useWatch({ control: form.control, name: "reasons" });

    useEffect(() => {
        if (open) form.reset({ reasons: [], other_reason: "", password: "", confirm_email: "", requires_password: preview.data?.requires_password ?? false, email: preview.data?.email ?? "" });
    }, [open, preview.data, form]);

    const toggle = (id: AccountDeletionReason, on: boolean) =>
        form.setValue("reasons", on ? [...reasons, id] : reasons.filter((r) => r !== id), { shouldValidate: form.formState.isSubmitted });

    const submit = form.handleSubmit((v) =>
        remove.mutate({
            reasons: v.reasons as AccountDeletionReason[],
            other_reason: v.reasons.includes("OTHER") ? v.other_reason.trim() : null,
            password: v.requires_password ? v.password : null,
            confirm_email: v.confirm_email.trim(),
        }),
    );

    const data = preview.data;
    const blocked = data?.organizations.filter((o) => o.outcome === "blocked") ?? [];

    return (
        <Dialog open={open} onOpenChange={(o) => !remove.isPending && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Delete your account?</DialogTitle>
                    <DialogDescription>Your sign-in, sessions, devices, settings and photo are deleted. You cannot undo this.</DialogDescription>
                </DialogHeader>

                {!data ? (
                    <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-24" /></div>
                ) : (
                    <Form {...form}>
                        <form id="delete-account-form" onSubmit={submit} className="space-y-4">
                            {data.organizations.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-sm font-medium text-foreground">Your organizations</div>
                                    <ul className="divide-y divide-border rounded-md border border-border">
                                        {data.organizations.map((o) => (
                                            <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                                                <span className="truncate text-foreground">{o.display_name}</span>
                                                <span className={o.outcome === "left" ? "shrink-0 text-xs text-muted-foreground" : "shrink-0 text-xs text-danger"}>{getDropdownOptionLabel(AccountDeletionOutcomeOptions, o.outcome)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {blocked.length > 0 && (
                                <div className="flex gap-2 rounded-md border border-danger/40 bg-danger-soft p-3 text-sm text-foreground">
                                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
                                    <span>
                                        You are the only owner of {blocked.map((o) => o.display_name).join(", ")}. Make someone else an owner in Admin → Members, or remove the organization, before you delete your account.
                                    </span>
                                </div>
                            )}

                            <FormField control={form.control} name="reasons" render={() => (
                                <FormItem>
                                    <FormLabel>Why are you leaving?</FormLabel>
                                    <p className="text-xs text-muted-foreground">Pick all that apply. It helps us improve.</p>
                                    <div className="grid gap-1.5 sm:grid-cols-2">
                                        {AccountDeletionReasonOptions.map((r) => (
                                            <label key={r.id} className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-2 text-sm text-foreground hover:bg-muted/50">
                                                <Checkbox className="mt-0.5" checked={reasons.includes(r.id)} onCheckedChange={(v) => toggle(r.id, v === true)} />
                                                <span>{r.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )} />

                            {reasons.includes("OTHER") && (
                                <FormField control={form.control} name="other_reason" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Other reason</FormLabel>
                                        <FormControl><Textarea rows={3} maxLength={1000} placeholder="Tell us more" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            )}

                            {data.requires_password && (
                                <FormField control={form.control} name="password" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Password</FormLabel>
                                        <FormControl><Input type="password" autoComplete="current-password" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            )}

                            <FormField control={form.control} name="confirm_email" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Type <span className="font-medium">{data.email}</span> to confirm</FormLabel>
                                    <FormControl><Input type="email" autoComplete="off" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        </form>
                    </Form>
                )}

                <DialogFooter>
                    <Button variant="ghost" disabled={remove.isPending} onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button type="submit" form="delete-account-form" variant="destructive" loading={remove.isPending} disabled={!data || !data.can_delete}>
                        <Trash2 /> Delete account
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
