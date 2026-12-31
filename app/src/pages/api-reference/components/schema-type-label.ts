import type { ApiSchema } from "@/features/api-reference/interfaces/api-reference.interfaces";

/** "string", "array of objects", "enum", "Contact" (a named schema) … with " or null" when nullable. */
export function typeLabel(s: ApiSchema | undefined): string {
    if (!s) return "any";
    const nullable = s.nullable ? " or null" : "";
    if (s.enum?.length) return `enum${nullable}`;
    const union = s.oneOf ?? s.anyOf;
    if (union) return union.map(typeLabel).join(" or ") + nullable;
    if (s.type === "array") {
        const item = typeLabel(s.items);
        return `list of ${item === "object" ? "objects" : item}${nullable}`;
    }
    if (s.type === "object" || s.properties) return `${s.properties || !s["x-ref"] ? "object" : s["x-ref"]}${nullable}`;
    if (!s.type && !s.format) return `any${nullable}`;
    return `${s.type ?? "string"}${s.format && s.format !== "binary" ? ` (${s.format})` : s.format === "binary" ? " (file)" : ""}${nullable}`;
}
