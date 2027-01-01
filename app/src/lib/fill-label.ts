/** Fill `{name}` placeholders of API-provided wording (document / signing labels): fillLabel("Hi {name}", { name: "Ann" }). `{{variables}}` are kept. */
export function fillLabel(template: string, vars: Record<string, string | number>): string {
    return template.replace(/(?<!\{)\{(\w+)\}(?!\})/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
