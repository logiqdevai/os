import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PasswordInput } from "@/components/ui/password-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { VaultEntryTypeOptions } from "@/config/constants/dropdowns/files/files.options";
import { useCreateVaultEntry } from "@/features/files/hooks/use-files";
import type { VaultEntryType } from "@/features/files/interfaces/files.interfaces";

const schema = z.object({
    name: z.string().trim().min(1, "Required").max(160),
    type: z.enum(["PASSWORD", "API_KEY", "SSH_KEY", "NOTE", "FILE"]),
    username: z.string().max(255).optional(),
    secret: z.string().min(1, "Enter the secret").max(20000),
    url: z.string().max(2000).optional(),
    notes: z.string().max(5000).optional(),
    expires_at: z.string().optional(),
});
type Values = z.infer<typeof schema>;

/**
 * New credential (17 §12). `scope` files it under a CRM contact and/or customer company (the company defaults to the
 * contact's on the server); without it the credential belongs to the organization.
 * @perm documents.vault.manage · @api POST /files/vault/entries
 */
export function VaultFormDialog({ open, onOpenChange, scope, description }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    scope?: { company_id?: string; contact_id?: string };
    description?: string;
}) {
    const create = useCreateVaultEntry();
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", type: "PASSWORD", username: "", secret: "", url: "", notes: "", expires_at: "" } });
    useEffect(() => { if (open) form.reset(); }, [open, form]);
    const submit = form.handleSubmit((v) => create.mutate(
        { ...scope, name: v.name, type: v.type as VaultEntryType, username: v.username || undefined, secret: v.secret, url: v.url || undefined, notes: v.notes || undefined, expires_at: v.expires_at ? new Date(`${v.expires_at}T23:59:59`).toISOString() : undefined },
        { onSuccess: () => onOpenChange(false) },
    ));
    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4" autoComplete="off">
                        <DialogHeader><DialogTitle>New credential</DialogTitle><DialogDescription>{description ?? "The secret is encrypted before it is stored and is never shown in lists."}</DialogDescription></DialogHeader>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input autoFocus placeholder="Acme — production hosting" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="type" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Type</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange}>
                                        <FormControl><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>{VaultEntryTypeOptions.filter((o) => o.id !== "FILE").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="username" render={({ field }) => (<FormItem><FormLabel>Username</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl></FormItem>)} />
                        </div>
                        <FormField control={form.control} name="secret" render={({ field }) => (<FormItem><FormLabel>Secret</FormLabel><FormControl>{form.watch("type") === "SSH_KEY" || form.watch("type") === "NOTE" ? <Textarea rows={4} className="font-mono text-xs" {...field} /> : <PasswordInput autoComplete="new-password" {...field} />}</FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="url" render={({ field }) => (<FormItem><FormLabel>URL</FormLabel><FormControl><Input placeholder="https://" {...field} /></FormControl></FormItem>)} />
                        <FormField control={form.control} name="expires_at" render={({ field }) => (<FormItem><FormLabel>Expires</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormDescription>You get a warning 30 days before.</FormDescription></FormItem>)} />
                        <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea rows={2} {...field} /></FormControl></FormItem>)} />
                        <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button><Button type="submit" loading={create.isPending}>Save credential</Button></DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

