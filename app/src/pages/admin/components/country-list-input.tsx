import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CountrySelect } from "@/components/ui/country-select";
import { Flag } from "@/components/ui/flag";
import { countryFlag, countryName } from "@/lib/locale-codes.utils";

/** List of ISO 3166-1 alpha-2 country codes: removable flag chips plus the shared CountrySelect to add one. */
export function CountryListInput({ value, onChange, disabled, "aria-label": ariaLabel }: { value: string[]; onChange: (value: string[]) => void; disabled?: boolean; "aria-label": string }) {
    return (
        <div className="space-y-2">
            {value.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {value.map((code) => (
                        <Badge key={code} variant="neutral" className="gap-1.5 pr-0.5">
                            <Flag code={countryFlag(code)} />
                            {countryName(code)} <span className="font-mono text-muted-foreground">{code}</span>
                            {!disabled && (
                                <button type="button" className="rounded-xs p-0.5 hover:bg-border-soft hover:text-foreground" aria-label={`Remove ${countryName(code)}`} onClick={() => onChange(value.filter((c) => c !== code))}>
                                    <X className="size-3" />
                                </button>
                            )}
                        </Badge>
                    ))}
                </div>
            )}
            {!disabled && <CountrySelect aria-label={ariaLabel} value="" placeholder="Add a country" exclude={value} onChange={(code) => code && onChange([...value, code])} className="sm:max-w-xs" />}
        </div>
    );
}
