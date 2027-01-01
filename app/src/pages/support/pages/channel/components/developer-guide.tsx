import { useState, type ReactNode } from "react";
import { KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { CodeBlock } from "@/components/ui/code-block";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { formatDateTime } from "@/lib/format";
import { useCreateIdentitySecret, useRemoveIdentitySecret } from "@/features/support/hooks/use-support";
import type { SupportChannel } from "@/features/support/interfaces/support.interfaces";
import { widgetSnippet } from "@/pages/support/utils/widget-snippet";

function Block({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {children}
        </div>
    );
}

const COMMANDS: { cmd: string; does: string }[] = [
    { cmd: `LogiqSupport("identify", { user_id, user_hash, name, email, attributes })`, does: "Tell the chat who is logged in. Name and email are not asked for, and agents see the details. Call it again whenever they change." },
    { cmd: `LogiqSupport("logout")`, does: "Forget the user and their conversation on this browser. Call it when your user logs out." },
    { cmd: `LogiqSupport("show")`, does: "Show the bubble, whatever the page rules say." },
    { cmd: `LogiqSupport("hide")`, does: "Hide the bubble (the conversation and new replies are kept)." },
    { cmd: `LogiqSupport("auto")`, does: "Forget show / hide and follow the page rules again." },
    { cmd: `LogiqSupport("open")`, does: "Open the chat panel, e.g. from your own “Contact support” button. Shows the bubble if it was hidden." },
    { cmd: `LogiqSupport("close")`, does: "Close the chat panel." },
    { cmd: `LogiqSupport("toggle")`, does: "Open or close the chat panel." },
    { cmd: `LogiqSupport("on", event, callback)`, does: "Listen to an event (below). LogiqSupport(\"off\", event, callback) stops listening." },
];

const EVENTS: { name: string; data: string }[] = [
    { name: "ready", data: "The chat loaded (after identify was applied)." },
    { name: "open / close", data: "The panel opened or closed." },
    { name: "unread", data: "Number of unread replies (0 when the panel opens). Use it for your own badge while the bubble is hidden." },
    { name: "message", data: "A new reply from your team or the AI: { id, body, author_name, is_ai, created_at }." },
];

const NODE = `import crypto from "node:crypto";

// On your server, never in the browser.
// IDENTITY_SECRET = the secret created on this page.
export function supportUserHash(userId) {
  return crypto
    .createHmac("sha256", process.env.IDENTITY_SECRET)
    .update(String(userId))
    .digest("hex");
}`;

const PHP = `<?php
// On your server, never in the browser.
// IDENTITY_SECRET = the secret created on this page.
function supportUserHash(string $userId): string
{
    return hash_hmac('sha256', $userId, getenv('IDENTITY_SECRET'));
}

$userHash = supportUserHash((string) $user->id);`;

const PYTHON = `import hashlib
import hmac
import os


# On your server, never in the browser.
# IDENTITY_SECRET = the secret created on this page.
def support_user_hash(user_id: str) -> str:
    secret = os.environ["IDENTITY_SECRET"].encode()
    return hmac.new(secret, str(user_id).encode(), hashlib.sha256).hexdigest()`;

const CSHARP = `using System.Security.Cryptography;
using System.Text;

// On your server, never in the browser.
// identitySecret = the secret created on this page.
public static string SupportUserHash(string userId, string identitySecret)
{
    using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(identitySecret));
    var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(userId));
    return Convert.ToHexString(hash).ToLowerInvariant();
}`;

const IDENTIFY = `// After your user logs in (React: in an effect that runs when the user changes).
LogiqSupport("identify", {
  user_id: user.id, // your own, stable user id
  user_hash: user.supportUserHash, // from your server (see "Identity verification")
  name: user.fullName,
  email: user.email,
  // Anything that helps your team, shown on the conversation. Flat values, up to 50 keys.
  attributes: {
    plan: "Pro",
    company: "Acme",
    account_id: 4821,
    app_version: "2.3.1",
  },
});

// When your user logs out:
LogiqSupport("logout");`;

const CONTROL = `// Hide the bubble on checkout, follow the page rules elsewhere.
if (location.pathname.startsWith("/checkout")) {
  LogiqSupport("hide");
} else {
  LogiqSupport("auto");
}

// Your own "Contact support" button:
document
  .querySelector("#contact-support")
  .addEventListener("click", () => LogiqSupport("open"));

// Your own unread badge:
LogiqSupport("on", "unread", (count) => setSupportBadge(count));`;

const TS = `// Optional: TypeScript declaration, e.g. src/logiq-support.d.ts
type LogiqSupportEvent = "ready" | "open" | "close" | "unread" | "message";

interface LogiqSupportIdentity {
  user_id: string;
  user_hash?: string;
  name?: string;
  email?: string;
  attributes?: Record<string, string | number | boolean | null>;
}

declare function LogiqSupport(cmd: "identify", identity: LogiqSupportIdentity): void;
declare function LogiqSupport(cmd: "logout" | "show" | "hide" | "auto" | "open" | "close" | "toggle"): void;
declare function LogiqSupport(cmd: "on" | "off", event: LogiqSupportEvent, callback?: (data?: unknown) => void): void;`;

/**
 * Developer guide of a widget channel: install snippet, the LogiqSupport JavaScript API, logged-in users and app
 * attributes, identity verification (secret shown once), events and TypeScript types.
 * @perm VIEW support.inboxes.read · identity secret support.inboxes.manage
 * @api POST/DELETE /support/channels/:id/identity-secret · @audit support_channel.identity_secret_set / _removed
 */
export function DeveloperGuide({ channel, canManage }: { channel: SupportChannel; canManage: boolean }) {
    const create = useCreateIdentitySecret();
    const remove = useRemoveIdentitySecret();
    const [secret, setSecret] = useState<string | null>(null);
    const [confirmReplace, setConfirmReplace] = useState(false);
    const [confirmOff, setConfirmOff] = useState(false);
    const on = !!channel.has_identity_secret;
    const makeSecret = () => create.mutate(channel.id, { onSuccess: (r) => setSecret(r.secret) });
    if (!channel.widget_key) return null;

    return (
        <div className="space-y-8">
            <Block title="1. Install">
                <p className="text-[13px] text-muted-foreground">Add this once to every page of your website or app, just before <code>&lt;/body&gt;</code> (in a single-page app: in <code>index.html</code>). The first line lets your code call <code>LogiqSupport(…)</code> straight away, even before the chat has loaded.</p>
                <CodeBlock language="html" code={widgetSnippet(channel.widget_key)} />
            </Block>

            <Block title="2. Commands">
                <div className="overflow-x-auto rounded-md border border-border">
                    <table className="w-full text-left text-[13px]">
                        <thead className="bg-secondary/60 text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Call</th><th className="px-3 py-2 font-medium">What it does</th></tr></thead>
                        <tbody className="divide-y divide-border">
                            {COMMANDS.map((c) => (
                                <tr key={c.cmd}><td className="whitespace-nowrap px-3 py-2 align-top font-mono text-xs text-foreground">{c.cmd}</td><td className="px-3 py-2 text-muted-foreground">{c.does}</td></tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <CodeBlock language="javascript" code={CONTROL} />
            </Block>

            <Block title="3. Logged-in users and extra details">
                <p className="text-[13px] text-muted-foreground">
                    Call <code>identify</code> when your user is logged in. The chat stops asking for a name and email, and your team sees the user id, the details and any <code>attributes</code> you send (plan, company, account id…) next to the conversation. Without <code>identify</code>, visitors are anonymous and type their name and email themselves.
                </p>
                <CodeBlock language="javascript" code={IDENTIFY} />
            </Block>

            <Block title="4. Identity verification">
                <div className="flex flex-wrap items-start gap-3 rounded-md border border-border p-3">
                    {on ? <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" /> : <ShieldOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
                    <div className="min-w-0 flex-1 space-y-1 text-[13px]">
                        <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                            {on ? "On" : "Off"}
                            {on ? <Badge variant="success">Users verified</Badge> : <Badge variant="warning">Anyone could claim a user id</Badge>}
                        </div>
                        <p className="text-muted-foreground">
                            {on
                                ? `identify() must include user_hash, signed on your server with this channel's secret${channel.identity_secret_set_at ? ` (created ${formatDateTime(channel.identity_secret_set_at)})` : ""}. Unsigned or wrongly signed users are treated as anonymous. Verified users see their conversation on every device.`
                                : "Without a secret, identify() is accepted as is and agents see the user as unverified. Turn this on so nobody can pretend to be another user from the browser console."}
                        </p>
                    </div>
                    {canManage && (
                        <div className="flex flex-wrap gap-2">
                            {on ? (
                                <>
                                    <Button size="sm" variant="outline" onClick={() => setConfirmReplace(true)} loading={create.isPending}><KeyRound /> New secret</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setConfirmOff(true)}>Turn off</Button>
                                </>
                            ) : (
                                <Button size="sm" onClick={makeSecret} loading={create.isPending}><KeyRound /> Create secret</Button>
                            )}
                        </div>
                    )}
                </div>
                <p className="text-[13px] text-muted-foreground">Compute <code>user_hash</code> on your server and send it to the page with the user. Keep the secret on the server only.</p>
                <Tabs defaultValue="node">
                    <TabsList>
                        <TabsTrigger value="node">Node.js</TabsTrigger>
                        <TabsTrigger value="php">PHP</TabsTrigger>
                        <TabsTrigger value="python">Python</TabsTrigger>
                        <TabsTrigger value="csharp">C#</TabsTrigger>
                    </TabsList>
                    <TabsContent value="node" className="mt-2"><CodeBlock language="javascript" code={NODE} /></TabsContent>
                    <TabsContent value="php" className="mt-2"><CodeBlock language="php" code={PHP} /></TabsContent>
                    <TabsContent value="python" className="mt-2"><CodeBlock language="python" code={PYTHON} /></TabsContent>
                    <TabsContent value="csharp" className="mt-2"><CodeBlock language="csharp" code={CSHARP} /></TabsContent>
                </Tabs>
            </Block>

            <Block title="5. Events">
                <ul className="space-y-1.5 text-[13px]">
                    {EVENTS.map((e) => <li key={e.name}><code className="text-foreground">{e.name}</code> <span className="text-muted-foreground">— {e.data}</span></li>)}
                </ul>
            </Block>

            <Block title="6. Where the bubble shows">
                <p className="text-[13px] text-muted-foreground">Set <strong>Page rules</strong> under <strong>Appearance</strong> (all pages, only some, or all except some). They are checked again on every route change. <code>show</code> / <code>hide</code> from your code win until you call <code>auto</code>. Page rules only control what visitors see; <strong>Allowed sites</strong> decides which websites may load the chat at all.</p>
            </Block>

            <Block title="TypeScript (optional)">
                <CodeBlock language="typescript" code={TS} />
            </Block>

            <Dialog open={!!secret} onOpenChange={(o) => !o && setSecret(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Identity secret</DialogTitle>
                        <DialogDescription>Copy it now and store it on your server (for example as IDENTITY_SECRET). It is shown only once.</DialogDescription>
                    </DialogHeader>
                    <div className="flex items-center gap-2">
                        <code className="min-w-0 flex-1 break-all rounded border border-border bg-secondary px-2 py-1.5 text-xs text-foreground">{secret}</code>
                        <CopyButton size="icon-sm" variant="ghost" iconOnly text={secret ?? ""} aria-label="Copy secret" />
                    </div>
                    <DialogFooter><Button onClick={() => setSecret(null)}>Done</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmationDialog
                isOpen={confirmReplace}
                onClose={() => setConfirmReplace(false)}
                title="Create a new secret?"
                description="The current secret stops working at once: logged-in users are treated as anonymous until your server signs with the new one."
                confirmText="Create new secret"
                variant="destructive"
                onConfirm={() => { setConfirmReplace(false); makeSecret(); }}
            />
            <ConfirmationDialog
                isOpen={confirmOff}
                onClose={() => setConfirmOff(false)}
                title="Turn identity verification off?"
                description="identify() is then accepted without a signature, so anyone could claim to be one of your users. Agents see those users as unverified."
                confirmText="Turn off"
                variant="destructive"
                onConfirm={() => { setConfirmOff(false); remove.mutate(channel.id); }}
            />
        </div>
    );
}
