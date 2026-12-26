import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountrySelect } from "@/components/ui/country-select";
import { getBrowserCountry } from "@/lib/locale-codes.utils";
import { useCreateOrganization } from "@/features/session/hooks/use-session";
import { createOrganizationSchema, type CreateOrganizationFormValues } from "@/features/session/validation-schemas/session.schema";

export function CreateOrganizationDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const create = useCreateOrganization();
    const navigate = useNavigate();
    const form = useForm<CreateOrganizationFormValues>({ resolver: zodResolver(createOrganizationSchema), defaultValues: { name: "", country: getBrowserCountry() ?? "" } });
    const country = useWatch({ control: form.control, name: "country" });

    const submit = form.handleSubmit((values) =>
        create.mutate({ name: values.name, country: values.country || undefined }, {
            // The new organization opens (no success toast); a failure is toasted once by the global MutationCache.
            onSuccess: () => {
                onOpenChange(false);
                form.reset();
                navigate("/home");
            },
        })
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>New organization</DialogTitle>
                        <DialogDescription>You become its owner. Data is fully separate from your other organizations.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="org-name">Organization name</Label>
                        <Input id="org-name" autoFocus {...form.register("name")} placeholder="Acme Studio" />
                        {form.formState.errors.name && <p className="text-xs text-danger">{form.formState.errors.name.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="org-country">Country</Label>
                        <CountrySelect id="org-country" value={country} onChange={(c) => form.setValue("country", c)} emptyLabel="Not set" />
                        <p className="text-xs text-muted-foreground">Used for your default tax rates. You can change it later.</p>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                        <Button type="submit" loading={create.isPending}>Create</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
