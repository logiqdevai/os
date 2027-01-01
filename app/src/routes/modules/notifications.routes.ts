/** Addresses of the Notifications app. */
export const NotificationsRoutes = {
    root: "/notifications",
    preferences: "/notifications/preferences",
    devices: "/notifications/preferences/devices",
    adminEvents: "/notifications/admin/events",
    adminEvent: (id: string) => `/notifications/admin/events/${id}`,
    notification: (id: string) => `/notifications/${id}`,
} as const;
