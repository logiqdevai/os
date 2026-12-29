import { useEffect, useState } from "react";
import { CheckCircle2, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSetChannelPageRules } from "@/features/support/hooks/use-support";
import type { PageRuleMode, PageRules, SupportChannel } from "@/features/support/interfaces/support.interfaces";

const MODES: { id: PageRuleMode; label: string }[] = [
    { id: "all", label: "Show on all pages" },
    { id: "only", label: "Show only on these pages" },
    { id: "except", label: "Show on all pages except these" },
];

const readPageRules = (channel: SupportChannel): PageRules => {
    const r = (channel.config as { page_rules?: Partial<PageRules> } | null)?.page_rules;
    return { mode: r?.mode === "only" || r?.mode === "except" ? r.mode : "all", paths: Array.isArray(r?.paths) ? r.paths : [] };
};

const normPath = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
const escapeGlob = (s: string) => s.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\/]/g, "\\$&")).join(".*");
/** `*` matches anything; "/a/*" also matches "/a" itself (same as the widget script). */
const toRegex = (p: string) => {
    const n = normPath(p);
    return n.length > 2 && n.endsWith("/*") ? new RegExp(`^${escapeGlob(n.slice(0, -2))}(/.*)?$`, "i") : new RegExp(`^${escapeGlob(n)}$`, "i");
};

/** Same rule as the widget script: does the bubble show on this path (pathname, or a `#/…` hash route)? */
function pageRulesAllow(rules: PageRules, path: string): boolean {
    if (rules.mode === "all" || !rules.paths.length) return true;
    const p = normPath(path.split("?")[0] || "/");
    const hit = rules.paths.some((r) => toRegex(r).test(p));
    return rules.mode === "only" ? hit : !hit;
}

const parsePaths = (text: string) => text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);

/**
 * Page rules inside the widget Appearance dialog: where the bubble shows by default. Saved as you change them
 * (PUT /support/channels/:id/page-rules); the site's own LogiqSupport("show" | "hide") calls override them.
 * @perm support.inboxes.manage · @audit support_channel.updated
 */
export function PageRulesField({ channel, enabled }: { channel: SupportChannel; enabled: boolean }) {
    const save = useSetChannelPageRules();
    const [mode, setMode] = useState<PageRuleMode>("all");
    const [text, setText] = useState("");
    const [test, setTest] = useState("/");
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!enabled) return;
        const r = readPageRules(channel);
        setMode(r.mode);
        setText(r.paths.join("\n"));
        // Only when the dialog opens: a background refresh must not reset typing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, channel.id]);

    const persist = (next: PageRules) => {
        const bad = next.paths.find((p) => !/^[/#*]/.test(p));
        if (bad) { setError(`“${bad}” must start with / (or #/ for hash routes)`); return; }
        setError(null);
        save.mutate({ id: channel.id, ...next });
    };
    const rules: PageRules = { mode, paths: parsePaths(text) };
    const shows = pageRulesAllow(rules, test || "/");

    return (
        <div className="space-y-3 rounded-md border border-border p-3">
            <div>
                <div className="text-sm font-medium text-foreground">Page rules</div>
                <p className="text-xs text-muted-foreground">Where the bubble appears. Checked again on every page change, also in single-page apps. Your code can still call <code>LogiqSupport("show")</code> or <code>("hide")</code>.</p>
            </div>
            <Select value={mode} onValueChange={(v) => { setMode(v as PageRuleMode); persist({ mode: v as PageRuleMode, paths: parsePaths(text) }); }}>
                <SelectTrigger aria-label="Page rules"><SelectValue /></SelectTrigger>
                <SelectContent>{MODES.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
            {mode !== "all" && (
                <div className="space-y-1.5">
                    <Label htmlFor="page-rule-paths">Pages</Label>
                    <Textarea id="page-rule-paths" rows={4} className="font-mono text-xs" placeholder={"/dashboard/*\n/settings\n#/help/*"} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => persist(rules)} />
                    <p className="text-xs text-muted-foreground">One path per line. <code>*</code> matches anything, e.g. <code>/projects/*</code>. Use <code>#/…</code> for hash routes. Query strings are ignored.</p>
                    {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
                </div>
            )}
            <div className="space-y-1.5">
                <Label htmlFor="page-rule-test">Try a path</Label>
                <div className="flex items-center gap-2">
                    <Input id="page-rule-test" className="font-mono text-xs" value={test} onChange={(e) => setTest(e.target.value)} placeholder="/dashboard/reports" />
                    <span className={`flex shrink-0 items-center gap-1 text-xs ${shows ? "text-success" : "text-muted-foreground"}`} aria-live="polite">
                        {shows ? <><CheckCircle2 className="size-3.5" /> Shows</> : <><EyeOff className="size-3.5" /> Hidden</>}
                    </span>
                </div>
            </div>
            {save.isError && <p className="text-xs text-destructive">Could not save the page rules. Try again.</p>}
        </div>
    );
}
