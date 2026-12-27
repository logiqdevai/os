import { Download, File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, MessageCircle, Music, Paperclip, Pin, PinOff } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { usePermission } from "@/hooks/use-permission";
import { formatDate } from "@/lib/format";
import { useChannelFiles, usePins, useSetPinned } from "@/features/messaging/hooks/use-messaging";
import { useOpenAttachment } from "@/features/messaging/hooks/use-messaging-admin";
import type { ChannelFile } from "@/features/messaging/interfaces/messaging.interfaces";
import { apiFileUrl } from "./message-attachments";
import { MessageContent } from "./encryption/encrypted-content";
import { PersonAvatar } from "./person-avatar";
import { formatBytes } from "./pending-attachments";

export const CHANNEL_TABS = ["messages", "files", "pins"] as const;
export type ChannelTab = (typeof CHANNEL_TABS)[number];
export const parseChannelTab = (v: string | null): ChannelTab => (CHANNEL_TABS as readonly string[]).includes(v ?? "") ? (v as ChannelTab) : "messages";

const trigger = "h-9 gap-1.5 rounded-none border-b-2 border-transparent px-1 text-[13px] font-medium text-muted-foreground shadow-none hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none";

/**
 * Slack-like tab row under the conversation header: Messages · Files · Pins. The active tab lives in the URL (`?tab=`),
 * so a tab can be linked and survives a reload.
 */
export function ChannelTabs({ value, onChange, pinCount }: { value: ChannelTab; onChange: (tab: ChannelTab) => void; pinCount: number }) {
    return (
        <Tabs value={value} onValueChange={(v) => onChange(v as ChannelTab)} className="shrink-0 border-b border-border px-2 md:px-4">
            <TabsList className="h-9 justify-start gap-4 rounded-none bg-transparent p-0" aria-label="Conversation sections">
                <TabsTrigger value="messages" className={trigger}><MessageCircle className="size-3.5" /> Messages</TabsTrigger>
                <TabsTrigger value="files" className={trigger}><Paperclip className="size-3.5" /> Files</TabsTrigger>
                <TabsTrigger value="pins" className={trigger}><Pin className="size-3.5" /> Pins{pinCount > 0 && <span className="text-muted-foreground tabular">{pinCount}</span>}</TabsTrigger>
            </TabsList>
        </Tabs>
    );
}

const ICONS: Record<string, typeof FileIcon> = { IMAGE: FileImage, PDF: FileText, DOCUMENT: FileText, SPREADSHEET: FileSpreadsheet, VIDEO: FileVideo, AUDIO: Music, VOICE_MESSAGE: Music, ARCHIVE: FileArchive };
const PanelSkeleton = () => <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;

/**
 * Files tab: every file shared in the conversation, newest first; click downloads through a signed URL.
 * @api GET /messaging/channels/:id/files · GET /messaging/attachments/:id/url · @perm messaging.messages.read
 */
export function ChannelFilesPanel({ channelId, onOpenMessage }: { channelId: string; onOpenMessage: (file: ChannelFile) => void }) {
    const files = useChannelFiles(channelId);
    const open = useOpenAttachment();
    const download = (f: ChannelFile) => open.mutate({ id: f.id, disposition: "attachment" }, { onSuccess: (r) => window.open(apiFileUrl(r.path), "_blank", "noopener") });
    if (files.isPending) return <PanelSkeleton />;
    if (files.error) return <div className="p-4"><ErrorState error={files.error} onRetry={() => files.refetch()} /></div>;
    if (!files.data.data.length) return <EmptyState icon={Paperclip} title="No files yet" description="Files shared in this conversation show up here." />;
    return (
        <ul className="min-h-0 flex-1 divide-y divide-border-soft overflow-y-auto">
            {files.data.data.map((f) => {
                const Icon = ICONS[f.kind] ?? FileIcon;
                return (
                    <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground"><Icon className="size-4" /></span>
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-foreground">{f.file_name}</div>
                            <div className="truncate text-xs text-muted-foreground">
                                {[f.author?.name, formatDate(f.created_at, "d MMM yyyy HH:mm"), formatBytes(f.size_bytes)].filter(Boolean).join(" · ")}
                            </div>
                        </div>
                        <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => onOpenMessage(f)}>View message</Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => download(f)} aria-label={`Download ${f.file_name}`}><Download /></Button>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * Pins tab: pinned messages of the conversation; members with messaging.messages.pin can unpin.
 * @api GET /messaging/channels/:id/pins · DELETE /messaging/messages/:id/pin · @perm messaging.messages.read (unpin messaging.messages.pin)
 */
export function ChannelPinsPanel({ channelId }: { channelId: string }) {
    const pins = usePins(channelId);
    const setPinned = useSetPinned();
    const canPin = usePermission("messaging.messages.pin");
    if (pins.isPending) return <PanelSkeleton />;
    if (pins.error) return <div className="p-4"><ErrorState error={pins.error} onRetry={() => pins.refetch()} /></div>;
    if (!pins.data.data.length) return <EmptyState icon={Pin} title="Nothing pinned" description="Pin important messages from their menu." />;
    return (
        <ul className="min-h-0 flex-1 divide-y divide-border-soft overflow-y-auto">
            {pins.data.data.map((p) => (
                <li key={p.id} className="flex gap-3 px-4 py-3">
                    <PersonAvatar name={p.author?.name ?? "Unknown"} src={p.author?.profile_photo_url} />
                    <div className="min-w-0 flex-1">
                        <div className="text-xs text-muted-foreground"><span className="text-[13px] font-semibold text-foreground">{p.author?.name ?? "Unknown"}</span> · {formatDate(p.created_at, "d MMM HH:mm")}</div>
                        <MessageContent message={p} bodyClassName="line-clamp-4 text-[13px]" showAttachments={false} />
                    </div>
                    {canPin && (
                        <Button variant="ghost" size="icon-sm" aria-label="Unpin message" title="Unpin" onClick={() => setPinned.mutate({ id: p.id, pinned: false, channel_id: channelId })}><PinOff /></Button>
                    )}
                </li>
            ))}
        </ul>
    );
}
