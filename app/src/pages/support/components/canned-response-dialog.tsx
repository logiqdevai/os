import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { SaveStatus } from "@/components/ui/save-status";
import { useFormAutosave } from "@/hooks/use-autosave";
import { usePermission } from "@/hooks/use-permission";
import { CannedScopeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useCreateCannedResponse, useUpdateCannedResponse } from "@/features/support/hooks/use-support";
import { cannedFormSchema, type CannedFormValues } from "@/features/support/validation-schemas/support.schema";
import type { CannedResponse } from "@/features/support/interfaces/support.interfaces";

const toCannedDto = (v: CannedFormValues) => ({ name: v.name, shortcut: v.shortcut || undefined, category: v.category || undefined, body: v.body, scope: v.scope });

interface CannedResponseDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Edit this reply (autosaved); null creates a new one. */
    canned: CannedResponse | null;
    /** Text to start a new reply with (e.g. "Save as reply" from the composer). */
    initialBody?: string;
    /** Called with the created reply. */
    onCreated?: (canned: CannedResponse) => void;
}

/**
 * Saved reply form (13 §1), used by the saved replies page and the reply composer.
 * New reply: explicit Create. Existing reply: valid changes are saved as you edit (no Save button).
 * Sharing with everyone needs support.canned_responses.manage; personal replies need support.conversations.reply.
 */
export function CannedResponseDialog({ open, onOpenChange, canned, initialBody, onCreated }: CannedResponseDialogProps) {
    const canShare = usePermission("support.canned_responses.manage");
    const create = useCreateCannedResponse();
    const update = useUpdateCannedResponse();
    const form = useForm<CannedFormValues>({ resolver: zodResolver(cannedFormSchema), defaultValues: { name: "", shortcut: "", category: "", body: "", scope: "PERSONAL" } });

    useEffect(() => {
        if (open) form.reset({ name: canned?.name ?? "", shortcut: canned?.shortcut ?? "", category: canned?.category ?? "", body: canned?.body ?? initialBody ?? "", scope: canned?.scope === "TEAM" ? "ORGANIZATION" : canned?.scope ?? (canShare ? "ORGANIZATION" : "PERSONAL") });
        // Only when the dialog opens or switches reply: a background refresh after an autosave must not reset typing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, canned?.id, canShare, form]);

    const autosave = useFormAutosave(form, (v) => update.mutateAsync({ id: (canned as CannedResponse).id, ...toCannedDto(v) }), { enabled: open && !!canned });
    const close = () => { autosave.flush(); onOpenChange(false); };
    const submit = form.handleSubmit((v) => {
        if (canned) return close();
        create.mutate(toCannedDto(v), { onSuccess: (row) => { onOpenChange(false); onCreated?.(row as CannedResponse); } });
    });

    return (
        <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : !create.isPending && close())}>
            <DialogContent className="sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle className="flex flex-wrap items-center gap-2">{canned ? "Edit saved reply" : "New saved reply"}{canned && <SaveStatus state={autosave} className="font-normal" />}</DialogTitle>
                            <DialogDescription>Insert it from the reply composer or type its shortcut.</DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input autoFocus {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="shortcut" render={({ field }) => (<FormItem><FormLabel>Shortcut</FormLabel><FormControl><Input placeholder="/refund" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="category" render={({ field }) => (<FormItem><FormLabel>Category</FormLabel><FormControl><Input placeholder="Billing" {...field} /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="scope" render={({ field }) => (
                                <FormItem><FormLabel>Shared with</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Shared with"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>{CannedScopeOptions.filter((o) => o.id !== "TEAM" && (canShare || o.id === "PERSONAL")).map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>
                                    {!canShare && <FormDescription>Sharing with everyone needs the saved replies permission.</FormDescription>}</FormItem>
                            )} />
                        </div>
                        <FormField control={form.control} name="body" render={({ field }) => (<FormItem><FormLabel>Reply</FormLabel><FormControl><Textarea rows={7} placeholder="Hi {{customer.first_name}}, …" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <DialogFooter>
                            {canned ? (
                                <Button type="button" onClick={close}>Done</Button>
                            ) : (
                                <>
                                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                                    <Button type="submit" loading={create.isPending}>Create</Button>
                                </>
                            )}
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
