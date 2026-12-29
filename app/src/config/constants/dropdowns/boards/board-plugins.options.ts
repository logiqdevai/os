import type { BoardPluginInputType, BoardPluginPlacement } from "@/features/boards/interfaces/board-extensions.interfaces";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** 21 §28 — labels for organization plugins. */
export const BoardPluginPlacementOptions: DropdownOption<BoardPluginPlacement>[] = [
    { id: "MENU", label: "Plugins menu" },
    { id: "TOOLBAR", label: "Tool bar" },
];

export const BoardPluginInputTypeOptions: DropdownOption<BoardPluginInputType>[] = [
    { id: "text", label: "Text" },
    { id: "number", label: "Number" },
    { id: "boolean", label: "On/off" },
    { id: "color", label: "Color" },
    { id: "select", label: "List" },
];
