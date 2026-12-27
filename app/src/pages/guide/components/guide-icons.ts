import { Bell, BookOpen, CalendarDays, CheckSquare, FileSignature, FileText, Folder, FolderKanban, Globe, Handshake, LifeBuoy, MessageSquare, Receipt, Rocket, Send, Shield, Sparkles, Timer, Users, Wallet, Zap, type LucideIcon } from "lucide-react";

/** Icons named in api/src/assets/help/_categories.json. */
const ICONS: Record<string, LucideIcon> = {
    rocket: Rocket, handshake: Handshake, "file-text": FileText, "file-signature": FileSignature, "folder-kanban": FolderKanban,
    "check-square": CheckSquare, timer: Timer, calendar: CalendarDays, receipt: Receipt, wallet: Wallet, users: Users,
    "message-square": MessageSquare, "life-buoy": LifeBuoy, send: Send, "book-open": BookOpen, folder: Folder, bell: Bell,
    zap: Zap, globe: Globe, shield: Shield, sparkles: Sparkles,
};

export const guideIcon = (name: string): LucideIcon => ICONS[name] ?? BookOpen;
