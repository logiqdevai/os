import { Globe, Mail, MapPin, Phone } from "lucide-react";
import { countryName } from "@/lib/locale-codes.utils";
import { cn } from "@/lib/utils";
import type { PublicFooterLabels, PublicOrganization } from "@/interfaces/public-organization/public-organization.interface";

const DEFAULT_LABELS: PublicFooterLabels = { vat: "VAT", registration: "Reg. no." };

const hostOf = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

/**
 * Footer of every customer-facing page (client portal, /p/:token, /sign/:token, booking pages): the agency's details
 * from /admin/profile (legal name, address, phone, email, website, VAT and registration numbers), the footer text from
 * /admin/branding and an optional `note` line (e.g. "This page is private to its recipients").
 * Pages that follow a document's language (/p/:token, /sign/:token) pass that `language`, the `labels` the API returns
 * as `footer_labels` and a translated `note`; the others (portal, booking) show English.
 */
export function PublicPageFooter({ organization: org, note, labels = DEFAULT_LABELS, language, className }: {
    organization: PublicOrganization | null | undefined; note?: string; labels?: PublicFooterLabels; language?: string; className?: string;
}) {
    if (!org) return note ? <footer className={cn("px-4 py-6 text-center text-xs text-muted-foreground", className)}>{note}</footer> : null;
    const a = org.address;
    const address = [a?.line1, a?.line2, [a?.postal_code, a?.city].filter(Boolean).join(" "), a?.region, org.country ? countryName(org.country, language) : null].filter(Boolean).join(", ");
    const ids = [org.tax_identifiers?.vat_number ? `${labels.vat} ${org.tax_identifiers.vat_number}` : null, org.tax_identifiers?.registration_number ? `${labels.registration} ${org.tax_identifiers.registration_number}` : null].filter(Boolean);
    const name = org.legal_name || org.name;
    return (
        <footer className={cn("border-t border-border bg-card/40 text-xs text-muted-foreground", className)}>
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                    <div className="text-[13px] font-medium text-foreground">{name}</div>
                    {name !== org.name && <div>{org.name}</div>}
                    {ids.length > 0 && <div>{ids.join(" · ")}</div>}
                    {org.footer_text && <div className="max-w-md whitespace-pre-line">{org.footer_text}</div>}
                    {note && <div className="pt-1">{note}</div>}
                </div>
                <ul className="space-y-1.5 md:text-right">
                    {address && <li className="flex items-start gap-1.5 md:justify-end"><MapPin className="mt-px size-3.5 shrink-0" /><span>{address}</span></li>}
                    {org.contact_phone && <li className="flex items-center gap-1.5 md:justify-end"><Phone className="size-3.5 shrink-0" /><a className="hover:text-foreground hover:underline" href={`tel:${org.contact_phone.replace(/\s+/g, "")}`}>{org.contact_phone}</a></li>}
                    {org.contact_email && <li className="flex items-center gap-1.5 md:justify-end"><Mail className="size-3.5 shrink-0" /><a className="break-all hover:text-foreground hover:underline" href={`mailto:${org.contact_email}`}>{org.contact_email}</a></li>}
                    {org.website && <li className="flex items-center gap-1.5 md:justify-end"><Globe className="size-3.5 shrink-0" /><a className="hover:text-foreground hover:underline" href={org.website} target="_blank" rel="noreferrer">{hostOf(org.website)}</a></li>}
                </ul>
            </div>
        </footer>
    );
}
