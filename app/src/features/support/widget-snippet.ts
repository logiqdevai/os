import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";

const apiBase = () => environments.API_URL.replace(/\/+$/, "");

/**
 * The embed snippet of a widget channel: a tiny `LogiqSupport` stub that queues commands until the script loads (so the
 * page can call LogiqSupport("identify", …) right away), then the async widget script.
 */
export const widgetSnippet = (key: string) =>
    [
        "<script>",
        "  window.LogiqSupport = window.LogiqSupport || function () {",
        "    (LogiqSupport.q = LogiqSupport.q || []).push(arguments);",
        "  };",
        "</script>",
        `<script src="${apiBase()}${ApiRoutes.support.widgetScript(key)}" async></script>`,
    ].join("\n");

/** Test page served by the app (public/widget-demo.html) that loads the widget with this key. */
export const widgetDemoUrl = (key: string) => `/widget-demo.html?key=${encodeURIComponent(key)}&api=${encodeURIComponent(apiBase())}`;
