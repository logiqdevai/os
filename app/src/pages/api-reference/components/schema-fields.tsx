import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Markdown } from "@/components/ui/markdown";
import type { ApiField, ApiSchema } from "@/features/api-reference/interfaces/api-reference.interfaces";
import { typeLabel } from "./schema-type-label";

const BIG = 9007199254740991;
function constraints(s: ApiSchema): string[] {
    const out: string[] = [];
    if (s.minimum !== undefined && s.minimum > -BIG) out.push(`>= ${s.minimum}`);
    if (s.maximum !== undefined && s.maximum < BIG) out.push(`<= ${s.maximum}`);
    if (s.minLength !== undefined && s.minLength > 0) out.push(`min length ${s.minLength}`);
    if (s.maxLength !== undefined) out.push(`max length ${s.maxLength}`);
    return out;
}

/** The object whose properties a field shows when expanded: itself, a list's items, or a union's first object. */
function childObject(s: ApiSchema): ApiSchema | undefined {
    if (s.properties && Object.keys(s.properties).length) return s;
    if (s.type === "array" && s.items) return childObject(s.items);
    const union = s.oneOf ?? s.anyOf;
    return union?.map(childObject).find(Boolean);
}

/** One field: name, type, required / optional, default, constraints, description, allowed values, nested fields. */
function FieldRow({ name, schema, required, description, depth }: { name: string; schema: ApiSchema; required: boolean; description?: string; depth: number }) {
    const [open, setOpen] = useState(false);
    const child = depth < 7 ? childObject(schema) : undefined;
    const count = child ? Object.keys(child.properties ?? {}).length : 0;
    const extra = constraints(schema);
    const text = description ?? schema.description;
    return (
        <li className="border-b border-border py-3.5 last:border-b-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <code className="font-mono text-[13px] font-semibold text-foreground">{name}</code>
                <span className="text-[12px] text-muted-foreground">{typeLabel(schema)}</span>
                {required ? <span className="text-[11.5px] font-medium text-warning">Required</span> : <span className="text-[11.5px] text-muted-foreground">Optional</span>}
                {schema.default !== undefined && (
                    <span className="text-[12px] text-muted-foreground">
                        Defaults to <code className="rounded bg-secondary px-1 font-mono text-[11.5px] text-foreground">{JSON.stringify(schema.default)}</code>
                    </span>
                )}
                {extra.length > 0 && <span className="text-[12px] text-muted-foreground">{extra.join(" · ")}</span>}
            </div>
            {text && <Markdown source={text} className="mt-1 space-y-1.5 text-[13.5px] text-muted-foreground" />}
            {!!schema.enum?.length && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] text-muted-foreground">Allowed values:</span>
                    {schema.enum.map((v) => (
                        <code key={String(v)} className="rounded border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-[11.5px] text-foreground">{String(v)}</code>
                    ))}
                </div>
            )}
            {child && count > 0 && (
                <div className="mt-2.5">
                    <button
                        type="button"
                        onClick={() => setOpen((o) => !o)}
                        aria-expanded={open}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
                        {open ? "Hide" : "Show"} {count} {count === 1 ? "property" : "properties"}
                    </button>
                    {open && (
                        <div className="mt-2 rounded-lg border border-border px-4">
                            <SchemaProperties schema={child} depth={depth + 1} />
                        </div>
                    )}
                </div>
            )}
        </li>
    );
}

/** The properties of an object schema as a field list (or a one-line description of a non-object schema). */
export function SchemaProperties({ schema, depth = 0 }: { schema: ApiSchema; depth?: number }) {
    const obj = childObject(schema);
    if (!obj) {
        return (
            <p className="py-3 text-[13.5px] text-muted-foreground">
                <span className="font-mono text-[12.5px] text-foreground">{typeLabel(schema)}</span>
                {schema.description ? ` — ${schema.description.replace(/`/g, "")}` : ""}
            </p>
        );
    }
    const required = new Set(obj.required ?? []);
    return (
        <ul>
            {Object.entries(obj.properties ?? {}).map(([name, s]) => (
                <FieldRow key={name} name={name} schema={s} required={required.has(name)} depth={depth} />
            ))}
        </ul>
    );
}

/** Path / query / header parameters as a field list. */
export function ParameterList({ fields }: { fields: ApiField[] }) {
    return (
        <ul>
            {fields.map((f) => (
                <FieldRow key={`${f.in}:${f.name}`} name={f.name} schema={f.schema} required={f.required} description={f.description} depth={0} />
            ))}
        </ul>
    );
}
