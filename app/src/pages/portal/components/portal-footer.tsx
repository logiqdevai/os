import { Globe, Mail, MapPin, Phone } from "lucide-react";
import { countryName } from "@/lib/locale-codes.utils";
import type { PortalSession } from "@/features/portal/interfaces/portal.interfaces";

const hostOf = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

/**
 * Portal footer (07 §3): the agency's details from /admin/profile (legal name, address, phone, email, website,
 * VAT and registration numbers) and the footer text from /admin/branding when it is used in the portal.
 */
export function PortalFooter({ session }: { session: PortalSession }) {
    const org = session.organization;
    if (!org) return null;
    const a = org.address;
    const address = [a?.line1, a?.line2, [a?.postal_code, a?.city].filter(Boolean).join(" "), a?.region, org.country ? countryName(org.country) : null].filter(Boolean).join(", ");
    const email = session.support_email ?? org.contact_email;
    const ids = [org.tax_identifiers?.vat_number ? `VAT ${org.tax_identifiers.vat_number}` : null, org.tax_identifiers?.registration_number ? `Reg. no. ${org.tax_identifiers.registration_number}` : null].filter(Boolean);
    const name = org.legal_name || org.display_name;
    return (
        <footer className="border-t border-border bg-card/40 text-xs text-muted-foreground">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                    <div className="text-[13px] font-medium text-foreground">{name}</div>
                    {name !== org.display_name && <div>{org.display_name}</div>}
                    {ids.length > 0 && <div>{ids.join(" · ")}</div>}
                    {session.branding.footer_text && <div className="max-w-md whitespace-pre-line">{session.branding.footer_text}</div>}
                </div>
                <ul className="space-y-1.5 md:text-right">
                    {address && <li className="flex items-start gap-1.5 md:justify-end"><MapPin className="mt-px size-3.5 shrink-0" /><span>{address}</span></li>}
                    {org.contact_phone && <li className="flex items-center gap-1.5 md:justify-end"><Phone className="size-3.5 shrink-0" /><a className="hover:text-foreground hover:underline" href={`tel:${org.contact_phone.replace(/\s+/g, "")}`}>{org.contact_phone}</a></li>}
                    {email && <li className="flex items-center gap-1.5 md:justify-end"><Mail className="size-3.5 shrink-0" /><a className="hover:text-foreground hover:underline" href={`mailto:${email}`}>{email}</a></li>}
                    {org.website && <li className="flex items-center gap-1.5 md:justify-end"><Globe className="size-3.5 shrink-0" /><a className="hover:text-foreground hover:underline" href={org.website} target="_blank" rel="noreferrer">{hostOf(org.website)}</a></li>}
                </ul>
            </div>
        </footer>
    );
}
