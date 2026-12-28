import { lazy, Suspense } from "react";
import { Theme, type EmojiClickData } from "emoji-picker-react";
import { useTheme } from "@/hooks/use-theme";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// The picker (and its emoji data) is large: load it only when a popover actually opens.
const Picker = lazy(() => import("emoji-picker-react"));

interface EmojiPickerProps {
    /** Called with the chosen emoji character (e.g. "👍"). */
    onSelect: (emoji: string) => void;
    className?: string;
}

/** Full Unicode emoji picker (search, categories, skin tones, recents), themed with the app's light/dark mode. */
export function EmojiPicker({ onSelect, className }: EmojiPickerProps) {
    const { resolved } = useTheme();
    return (
        <Suspense fallback={<PickerPlaceholder className={className} />}>
            <Picker
                className={className}
                theme={resolved === "dark" ? Theme.DARK : Theme.LIGHT}
                width={320}
                height={380}
                lazyLoadEmojis
                previewConfig={{ showPreview: false }}
                onEmojiClick={(e: EmojiClickData) => onSelect(e.emoji)}
            />
        </Suspense>
    );
}

/** Same size and frame as the picker (search, categories, emoji grid) while its code loads, so the popover doesn't jump. */
function PickerPlaceholder({ className }: { className?: string }) {
    return (
        <div className={cn("flex h-[380px] w-[320px] flex-col overflow-hidden rounded-lg border border-border bg-popover shadow-md", className)} aria-busy="true" aria-label="Loading emoji">
            <div className="p-3 pb-2"><Skeleton className="h-9 w-full rounded-md" /></div>
            <div className="flex justify-between border-b border-border px-3 pb-2">
                {Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="size-5 rounded-full" />)}
            </div>
            <div className="relative min-h-0 flex-1 p-3">
                <Skeleton className="mb-2.5 h-3 w-24" />
                <div className="grid grid-cols-8 gap-2 opacity-60">
                    {Array.from({ length: 48 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-full" />)}
                </div>
                <div className="absolute inset-0 grid place-items-center"><Spinner /></div>
            </div>
        </div>
    );
}
