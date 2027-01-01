import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Markdown } from "tiptap-markdown";
import { TemplateVariable } from "./rich-text-template-variable";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, Check, ChevronDown, Code, Code2, Heading1, Heading2, Heading3, Italic, Link2, List, ListChecks, ListOrdered, Pilcrow, Quote, Strikethrough, Unlink } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface RichTextEditorProps {
    /** Markdown source (what the API stores and the `Markdown` renderer displays). */
    value: string | null | undefined;
    /** Called with the Markdown of the document on every edit. */
    onChange: (markdown: string) => void;
    placeholder?: string;
    disabled?: boolean;
    autoFocus?: boolean;
    /** Minimum height of the writing area, in rows of text (default 4). */
    rows?: number;
    id?: string;
    "aria-label"?: string;
    className?: string;
    onBlur?: () => void;
    /** Ctrl/⌘ + Enter (e.g. post a comment or note). */
    onSubmit?: () => void;
    /** No border, ring or fixed toolbar: a plain writing area with a floating toolbar on selection (inline editing). */
    bare?: boolean;
}

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
/** Markdown of the document; `{{template_variables}}` are kept verbatim (the serializer would escape their `_`). */
const markdownOf = (e: Editor) =>
    (e.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown().replace(/\{\{[^{}]*\}\}/g, (v) => v.replace(/\\([_*~[\]])/g, "$1"));

type Tool = { label: string; shortcut?: string; icon: typeof Bold; active: boolean; run: () => void };

/**
 * The app's one rich text editor, for every Markdown field (descriptions, notes, comments, release notes, articles…).
 * WYSIWYG with headings, bold / italic / strike, bulleted / numbered / task lists, quotes, inline code, code blocks,
 * links and tables; Markdown shortcuts as you type (`# `, `- `, `> `, `**bold**`) and keyboard shortcuts (Ctrl/⌘ + B, I,
 * Shift+X, K for links, Shift+7 / 8 / 9 for lists). It reads and writes Markdown, so stored values stay plain strings and
 * render with `<Markdown>` / `MarkdownField`. Works with react-hook-form (`value={field.value} onChange={field.onChange}`)
 * and autosave (`onChange` fires on every edit). Light and dark via theme tokens (`.rich-text` in index.css).
 */
export function RichTextEditor({ value, onChange, placeholder = "Write something…", disabled, autoFocus, rows = 4, id, "aria-label": ariaLabel, className, onBlur, onSubmit, bare }: RichTextEditorProps) {
    const lastEmitted = useRef(value ?? "");
    const [linkOpen, setLinkOpen] = useState(false);
    const submitRef = useRef(onSubmit);
    submitRef.current = onSubmit;
    const editor = useEditor({
        extensions: [
            StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
            Placeholder.configure({ placeholder }),
            TaskList,
            TaskItem.configure({ nested: true }),
            Table.configure({ resizable: false }),
            TableRow,
            TableHeader,
            TableCell,
            // {{variables}} are chips, so auto-linking never touches them (`contact.name` looks like a web address).
            TemplateVariable,
            Markdown.configure({ html: false, breaks: true, linkify: true, transformPastedText: true, tightLists: true }),
        ],
        content: value ?? "",
        editable: !disabled,
        autofocus: autoFocus ? "end" : false,
        editorProps: {
            attributes: { ...(id ? { id } : {}), ...(ariaLabel ? { "aria-label": ariaLabel } : {}), role: "textbox", "aria-multiline": "true" },
            handleKeyDown: (_view, event) => {
                const mod = event.metaKey || event.ctrlKey;
                if (mod && event.key.toLowerCase() === "k") { event.preventDefault(); setLinkOpen(true); return true; }
                if (mod && event.key === "Enter" && submitRef.current) { event.preventDefault(); submitRef.current(); return true; }
                return false;
            },
        },
        onUpdate: ({ editor: e }) => {
            const md = markdownOf(e);
            lastEmitted.current = md;
            onChange(md);
        },
        onBlur: () => onBlur?.(),
    });

    // Follow outside changes (form reset, a different record, a cleared composer) without echoing our own edits back.
    useEffect(() => {
        if (!editor) return;
        const next = value ?? "";
        if (next !== lastEmitted.current) {
            lastEmitted.current = next;
            editor.commands.setContent(next, { emitUpdate: false });
        }
    }, [value, editor]);
    useEffect(() => { editor?.setEditable(!disabled); }, [disabled, editor]);

    if (!editor) return null;

    const chain = () => editor.chain().focus();
    const marks: Tool[] = [
        { label: "Bold", shortcut: `${MOD}+B`, icon: Bold, active: editor.isActive("bold"), run: () => chain().toggleBold().run() },
        { label: "Italic", shortcut: `${MOD}+I`, icon: Italic, active: editor.isActive("italic"), run: () => chain().toggleItalic().run() },
        { label: "Strikethrough", shortcut: `${MOD}+Shift+X`, icon: Strikethrough, active: editor.isActive("strike"), run: () => chain().toggleStrike().run() },
        { label: "Inline code", shortcut: `${MOD}+E`, icon: Code, active: editor.isActive("code"), run: () => chain().toggleCode().run() },
    ];
    const blocks: Tool[] = [
        { label: "Text", shortcut: `${MOD}+Alt+0`, icon: Pilcrow, active: editor.isActive("paragraph"), run: () => chain().setParagraph().run() },
        { label: "Heading 1", shortcut: `${MOD}+Alt+1`, icon: Heading1, active: editor.isActive("heading", { level: 1 }), run: () => chain().toggleHeading({ level: 1 }).run() },
        { label: "Heading 2", shortcut: `${MOD}+Alt+2`, icon: Heading2, active: editor.isActive("heading", { level: 2 }), run: () => chain().toggleHeading({ level: 2 }).run() },
        { label: "Heading 3", shortcut: `${MOD}+Alt+3`, icon: Heading3, active: editor.isActive("heading", { level: 3 }), run: () => chain().toggleHeading({ level: 3 }).run() },
    ];
    const lists: Tool[] = [
        { label: "Bulleted list", shortcut: `${MOD}+Shift+8`, icon: List, active: editor.isActive("bulletList"), run: () => chain().toggleBulletList().run() },
        { label: "Numbered list", shortcut: `${MOD}+Shift+7`, icon: ListOrdered, active: editor.isActive("orderedList"), run: () => chain().toggleOrderedList().run() },
        { label: "Checklist", shortcut: `${MOD}+Shift+9`, icon: ListChecks, active: editor.isActive("taskList"), run: () => chain().toggleTaskList().run() },
    ];
    const extras: Tool[] = [
        { label: "Quote", shortcut: `${MOD}+Shift+B`, icon: Quote, active: editor.isActive("blockquote"), run: () => chain().toggleBlockquote().run() },
        { label: "Code block", shortcut: `${MOD}+Alt+C`, icon: Code2, active: editor.isActive("codeBlock"), run: () => chain().toggleCodeBlock().run() },
    ];
    const activeBlock = blocks.find((b) => b.active && b.label !== "Text") ?? blocks[0];

    const btn = (t: Tool, small?: boolean) => (
        <button key={t.label} type="button" title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label} aria-label={t.label} aria-pressed={t.active} disabled={disabled}
            // Keep the selection in the editor while a toolbar button is pressed.
            onMouseDown={(e) => e.preventDefault()} onClick={t.run}
            className={cn("inline-flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none", t.active && "bg-accent text-foreground")}>
            <t.icon className={small ? "size-3.5" : "size-4"} />
        </button>
    );
    const menu = (title: string, items: Tool[], trigger: ReactNode) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild disabled={disabled}>
                <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()}
                    className="inline-flex h-7 items-center gap-0.5 rounded px-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none">
                    {trigger}<ChevronDown className="size-3" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" onCloseAutoFocus={(e) => { e.preventDefault(); editor.commands.focus(); }}>
                {items.map((i) => (
                    <DropdownMenuItem key={i.label} onSelect={i.run}>
                        <i.icon className="size-4" />{i.label}
                        <span className="ml-auto pl-4 text-xs text-muted-foreground">{i.active ? <Check className="size-3.5" /> : i.shortcut}</span>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
    const linkTool: Tool = { label: "Link", shortcut: `${MOD}+K`, icon: Link2, active: editor.isActive("link"), run: () => setLinkOpen(true) };
    const sep = <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />;
    const toolbar = (
        <>
            {menu("Text style", blocks, <activeBlock.icon className="size-4" />)}
            {sep}
            {marks.map((t) => btn(t))}
            {btn(linkTool)}
            {sep}
            {lists.map((t) => btn(t))}
            {sep}
            {extras.map((t) => btn(t))}
        </>
    );

    return (
        <div className={cn(!bare && "rounded-md border border-input bg-transparent focus-within:ring-1 focus-within:ring-ring", disabled && "cursor-not-allowed opacity-50", className)}>
            <LinkPopover editor={editor} open={linkOpen} onOpenChange={setLinkOpen} />
            {bare && !disabled && (
                <BubbleMenu editor={editor} options={{ placement: "top", offset: 8 }}
                    shouldShow={({ editor: e, state }) => e.isEditable && !state.selection.empty && !e.isActive("codeBlock")}>
                    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg">
                        {toolbar}
                    </div>
                </BubbleMenu>
            )}
            {!bare && (
                <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1" role="toolbar" aria-label="Formatting">
                    {toolbar}
                </div>
            )}
            <EditorContent editor={editor} className={cn("rich-text text-sm", bare ? "px-0 py-0" : "px-3 py-2")} style={{ ["--rt-rows" as string]: rows }} />
        </div>
    );
}

/** Add / edit / remove the link on the selection (Ctrl/⌘ + K or the toolbar button). In-app popover, never a browser prompt. */
function LinkPopover({ editor, open, onOpenChange }: { editor: Editor; open: boolean; onOpenChange: (open: boolean) => void }) {
    const [href, setHref] = useState("");
    useEffect(() => { if (open) setHref((editor.getAttributes("link").href as string | undefined) ?? ""); }, [open, editor]);
    const close = () => { onOpenChange(false); editor.commands.focus(); };
    const apply = () => {
        const url = href.trim();
        const chain = editor.chain().focus().extendMarkRange("link");
        if (!url) chain.unsetLink().run();
        else {
            const full = /^(https?:|mailto:|tel:|\/|#)/i.test(url) ? url : `https://${url}`;
            if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: full } }] }).run();
            else chain.setLink({ href: full }).run();
        }
        onOpenChange(false);
    };
    return (
        <Popover open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
            <PopoverAnchor className="block h-0 w-full" />
            <PopoverContent side="top" align="start" className="w-80 p-2" onOpenAutoFocus={(e) => e.preventDefault()}>
                <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); apply(); }}>
                    <Input autoFocus value={href} onChange={(e) => setHref(e.target.value)} placeholder="Paste or type a link" aria-label="Link address" className="h-8"
                        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }} />
                    <Button type="submit" size="sm">Apply</Button>
                    {editor.isActive("link") && (
                        <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove link" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); onOpenChange(false); }}><Unlink /></Button>
                    )}
                </form>
            </PopoverContent>
        </Popover>
    );
}
