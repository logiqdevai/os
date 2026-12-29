import { useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut,
    ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
    DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut,
    DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BoardLive, EditorCommandId, MenuEntry } from "../engine/board-live";

/*
 * Every canvas action has a menu item, so nothing needs a keyboard shortcut (21 §5): the same entries show on right-click
 * on the canvas, in the tool bar's "More actions" menu (touch screens have no right-click) and, for view actions, in the
 * zoom menu. The selection actions come from the engine's own menu model, so labels follow the selection (Hide / Show,
 * Lock / Unlock, Create component / Create instance) and new engine commands appear without changes here.
 */

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`);

const sep = (): MenuEntry => ({ separator: true });

/** Short key names in menus: "Ctrl+Right Bracket" → "Ctrl+]". */
const KEY_NAMES: Record<string, string> = { "Right Bracket": "]", "Left Bracket": "[", Backslash: "\\", Backspace: "⌫", Delete: "Del", Enter: "↵", Escape: "Esc", Tab: "Tab" };
const shortKeys = (s?: string) => s?.replace(/Right Bracket|Left Bracket|Backslash|Backspace/g, (m) => KEY_NAMES[m] ?? m);

/** Drop leading / trailing / doubled separators left by groups that came out empty. */
function tidy(entries: MenuEntry[]): MenuEntry[] {
    const out: MenuEntry[] = [];
    for (const e of entries) {
        if (e.separator && (!out.length || out[out.length - 1].separator)) continue;
        out.push(e);
    }
    while (out.length && out[out.length - 1].separator) out.pop();
    return out;
}

/** View actions: zoom, frames, pages, guides and pixel grid. */
export function viewEntries(live: BoardLive): MenuEntry[] {
    const c = (id: EditorCommandId) => live.command(id);
    const v = live.view();
    return tidy([
        { label: "Zoom in", shortcut: mod("+"), action: () => live.zoomIn() },
        { label: "Zoom out", shortcut: mod("−"), action: () => live.zoomOut() },
        c("view.zoom100"), c("view.zoomFit"), c("view.zoomSelection"),
        sep(),
        c("view.zoomPreviousFrame"), c("view.zoomNextFrame"),
        sep(),
        c("view.previousPage"), c("view.nextPage"),
        sep(),
        { label: "Guides", checked: v.guides, onCheckedChange: () => live.toggleGuides() },
        { label: "Pixel grid", checked: v.pixelGrid, onCheckedChange: () => live.togglePixelGrid() },
    ]);
}

/** Everything that acts on the canvas: undo, clipboard, the engine's selection menu, selecting, view. */
export function canvasEntries(live: BoardLive, canEdit: boolean): MenuEntry[] {
    const c = (id: EditorCommandId) => live.command(id);
    const selected = live.selectedIds().length > 0;
    return tidy([
        ...(canEdit ? [c("edit.undo"), c("edit.redo"), sep()] : []),
        ...(canEdit ? [{ label: "Cut", shortcut: mod("X"), disabled: !selected, action: () => void live.copy(true) }] : []),
        { label: "Copy", shortcut: mod("C"), disabled: !selected, action: () => void live.copy() },
        ...(canEdit ? [{ label: "Paste", shortcut: mod("V"), action: () => void live.paste() }] : []),
        sep(),
        ...(canEdit && selected ? live.menus().canvas : []),
        sep(),
        {
            label: "Select",
            sub: tidy([c("selection.selectAll"), c("selection.selectInverse"), sep(), c("selection.selectParent"), c("selection.selectChildren"), c("selection.selectPreviousSibling"), c("selection.selectNextSibling")]),
        },
        { label: "View", sub: viewEntries(live) },
    ]);
}

const run = (live: BoardLive, e: Exclude<MenuEntry, { separator: true }>) => {
    if (e.action) e.action();
    else if (e.id) live.runCommand(e.id);
};

type Kit = typeof contextKit;
const contextKit = { Item: ContextMenuItem, Check: ContextMenuCheckboxItem, Sep: ContextMenuSeparator, Short: ContextMenuShortcut, Sub: ContextMenuSub, SubTrigger: ContextMenuSubTrigger, SubContent: ContextMenuSubContent };
const dropdownKit: Kit = { Item: DropdownMenuItem, Check: DropdownMenuCheckboxItem, Sep: DropdownMenuSeparator, Short: DropdownMenuShortcut, Sub: DropdownMenuSub, SubTrigger: DropdownMenuSubTrigger, SubContent: DropdownMenuSubContent } as never;

function Entries({ entries, live, kit }: { entries: MenuEntry[]; live: BoardLive; kit: Kit }) {
    const { Item, Check, Sep, Short, Sub, SubTrigger, SubContent } = kit;
    return (
        <>
            {entries.map((e, i) => {
                if (e.separator) return <Sep key={`s${i}`} />;
                const key = `${e.id ?? e.label}-${i}`;
                if (e.sub) {
                    return (
                        <Sub key={key}>
                            <SubTrigger disabled={e.disabled}>{e.label}</SubTrigger>
                            <SubContent className="max-h-[70dvh] min-w-48 overflow-y-auto"><Entries entries={e.sub} live={live} kit={kit} /></SubContent>
                        </Sub>
                    );
                }
                if (e.checked !== undefined) {
                    return <Check key={key} checked={e.checked} disabled={e.disabled} onCheckedChange={(v) => e.onCheckedChange?.(!!v)}>{e.label}{e.shortcut && <Short>{shortKeys(e.shortcut)}</Short>}</Check>;
                }
                return (
                    <Item key={key} disabled={e.disabled} onSelect={() => run(live, e)}>
                        {e.label}{e.shortcut && <Short className="whitespace-nowrap pl-4">{shortKeys(e.shortcut)}</Short>}
                    </Item>
                );
            })}
        </>
    );
}

/**
 * Right-click menu of the canvas. The entries are built when it opens (after the engine selected what was clicked).
 * @perm edit actions need the board's Editor role; viewers get Copy, Select and View.
 */
export function CanvasContextMenu({ live, canEdit, children }: { live: BoardLive | null; canEdit: boolean; children: ReactNode }) {
    const [entries, setEntries] = useState<MenuEntry[]>([]);
    return (
        <ContextMenu modal={false} onOpenChange={(open) => { if (open && live) setEntries(canvasEntries(live, canEdit)); }}>
            <ContextMenuTrigger asChild disabled={!live}>{children}</ContextMenuTrigger>
            {live && (
                <ContextMenuContent className="max-h-[80dvh] w-64 overflow-y-auto">
                    <Entries entries={entries} live={live} kit={contextKit} />
                </ContextMenuContent>
            )}
        </ContextMenu>
    );
}

/** "More actions" button of the tool bar: the right-click menu for touch screens and mouse users alike. */
export function CanvasActionsButton({ live, canEdit }: { live: BoardLive; canEdit: boolean }) {
    const [entries, setEntries] = useState<MenuEntry[]>([]);
    return (
        <DropdownMenu onOpenChange={(open) => { if (open) setEntries(canvasEntries(live, canEdit)); }}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-9 shrink-0" aria-label="More actions"><Ellipsis className="size-4" /></Button>
                    </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="top">More actions (or right-click the canvas)</TooltipContent>
            </Tooltip>
            <DropdownMenuContent side="top" align="end" className="max-h-[70dvh] w-64 overflow-y-auto">
                <Entries entries={entries} live={live} kit={dropdownKit} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** The zoom percentage as a menu of view actions. */
export function ZoomMenu({ live, zoom }: { live: BoardLive; zoom: number }) {
    const [entries, setEntries] = useState<MenuEntry[]>([]);
    return (
        <DropdownMenu onOpenChange={(open) => { if (open) setEntries(viewEntries(live)); }}>
            <DropdownMenuTrigger asChild>
                <button type="button" className="h-8 w-12 rounded-md text-center text-xs tabular-nums hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Zoom and view options">{Math.round(zoom * 100)}%</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-64">
                <Entries entries={entries} live={live} kit={dropdownKit} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
