import { environments } from "@/config/environments";

/** Absolute URL of an API path (signed file links, embeds, webhooks). */
export const apiUrl = (path = "") => `${environments.API_URL.replace(/\/+$/, "")}${path}`;
