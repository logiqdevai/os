import { Building2, Calendar, CalendarDays, Clock, Inbox, Layers, Link, RefreshCw, Trash2, Users } from "lucide-react";
import type { AppDefinition } from "../app.types";

/** 19 Calendar. Every key below exists in the permission catalog (api/prisma/seed/permission-catalog.ts). */
export const calendarApp: AppDefinition = {
    id: "calendar",
    label: "Calendar",
    icon: Calendar,
    basePath: "/calendar",
    module: "CALENDAR",
    viewPermissions: ["calendar.events.read", "calendar.events.read_own"],
    newAction: { label: "New event", to: "/calendar/new", permission: "calendar.events.create" },
    nav: [
        { items: [
            { label: "Calendar", to: "/calendar", icon: CalendarDays, end: true },
            { label: "Team availability", to: "/calendar/team", icon: Users, permissions: ["calendar.availability.read"] },
            { label: "Trash", to: "/calendar/trash", icon: Trash2, permissions: ["calendar.events.delete_own", "calendar.events.manage", "calendar.trash.manage"] },
        ] },
        { label: "Scheduling", items: [
            { label: "Booking links", to: "/calendar/booking-links", icon: Link, permissions: ["calendar.booking_links.manage"] },
            { label: "Bookings", to: "/calendar/bookings", icon: Inbox, permissions: ["calendar.bookings.read", "calendar.events.read_own"] },
            { label: "My availability", to: "/calendar/availability", icon: Clock, permissions: ["calendar.availability.read"] },
        ] },
        { label: "Resources", items: [
            { label: "Calendars", to: "/calendar/calendars", icon: Layers },
            { label: "Rooms & resources", to: "/calendar/resources", icon: Building2 },
            { label: "Connected calendars", to: "/calendar/connections", icon: RefreshCw, permissions: ["calendar.sync.manage_own", "calendar.sync.manage"] },
        ] },
    ],
};
