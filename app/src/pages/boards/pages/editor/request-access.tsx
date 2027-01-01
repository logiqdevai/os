import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BoardShareRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useRequestAccess } from "@/features/boards/hooks/use-boards";
import type { BoardShareRole } from "@/features/boards/interfaces/boards.interfaces";
import { Routes } from "@/routes/routes";

/**
 * A member opened a board link without access (21 §12): ask the owner for a role. Only the title is shown.
 * @api POST /boards/:id/access-requests
 */
export function RequestAccess({ boardId, title, pending, canRequest }: { boardId: string; title?: string; pending: boolean; canRequest: boolean }) {
    const [role, setRole] = useState<BoardShareRole>("VIEWER");
    const [message, setMessage] = useState("");
    const request = useRequestAccess();
    const sent = pending || request.isSuccess;
    return (
        <div className="flex h-full items-center justify-center p-4">
            <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted"><Lock className="size-5" /></div>
                <div>
                    <h1 className="text-lg font-semibold">You need access</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{title ? <>Ask the owner to share <span className="font-medium text-foreground">{title}</span> with you.</> : "Ask the owner to share this board with you."}</p>
                </div>
                {sent ? (
                    <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm"><Check className="size-4" />Request sent. You will get a notification when the owner answers.</div>
                ) : canRequest ? (
                    <div className="space-y-3">
                        <Select value={role} onValueChange={(v) => setRole(v as BoardShareRole)}>
                            <SelectTrigger aria-label="Access to ask for"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardShareRoleFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message (optional)" rows={3} maxLength={1000} aria-label="Message to the owner" />
                        <Button className="w-full" disabled={request.isPending} onClick={() => request.mutate({ id: boardId, role, message: message.trim() || undefined })}>{request.isPending && <Loader2 className="size-4 animate-spin" />}Request access</Button>
                    </div>
                ) : <p className="text-sm text-muted-foreground">You cannot request access to this board.</p>}
                <Button variant="ghost" asChild className="w-full"><Link to={Routes.boards.root}><ArrowLeft className="size-4" />All boards</Link></Button>
            </div>
        </div>
    );
}
