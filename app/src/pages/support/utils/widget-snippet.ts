import { ApiRoutes } from "@/config/api/routes";
import { apiUrl } from "@/lib/api-url";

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
        `<script src="${apiUrl()}${ApiRoutes.support.widgetScript(key)}" async></script>`,
    ].join("\n");

/** Test page served by the app (public/widget-demo.html) that loads the widget with this key. */
export const widgetDemoUrl = (key: string) => `/widget-demo.html?key=${encodeURIComponent(key)}&api=${encodeURIComponent(apiUrl())}`;
