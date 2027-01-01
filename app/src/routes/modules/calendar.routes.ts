/** Addresses of the Calendar app. */
export const CalendarRoutes = {
    root: "/calendar",
    newEvent: "/calendar/new",
    event: (id: string) => `/calendar/events/${id}`,
    bookings: "/calendar/bookings",
    booking: (id: string) => `/calendar/bookings/${id}`,
    connections: "/calendar/connections",
    connection: (id: string) => `/calendar/connections/${id}`,
} as const;
