import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Labels for the OpenPencil scene-graph enums edited in the Boards design inspector (21 §7). Values are the engine's. */

export const BoardBlendModeOptions: DropdownOption<string>[] = [
    { id: "NORMAL", label: "Normal" }, { id: "DARKEN", label: "Darken" }, { id: "MULTIPLY", label: "Multiply" }, { id: "COLOR_BURN", label: "Color burn" },
    { id: "LIGHTEN", label: "Lighten" }, { id: "SCREEN", label: "Screen" }, { id: "COLOR_DODGE", label: "Color dodge" }, { id: "OVERLAY", label: "Overlay" },
    { id: "SOFT_LIGHT", label: "Soft light" }, { id: "HARD_LIGHT", label: "Hard light" }, { id: "DIFFERENCE", label: "Difference" }, { id: "EXCLUSION", label: "Exclusion" },
    { id: "HUE", label: "Hue" }, { id: "SATURATION", label: "Saturation" }, { id: "COLOR", label: "Color" }, { id: "LUMINOSITY", label: "Luminosity" },
];

/** ConstraintType with the words Figma shows per axis. */
export const BoardConstraintOptions: { id: string; horizontal: string; vertical: string }[] = [
    { id: "MIN", horizontal: "Left", vertical: "Top" },
    { id: "MAX", horizontal: "Right", vertical: "Bottom" },
    { id: "STRETCH", horizontal: "Left & right", vertical: "Top & bottom" },
    { id: "CENTER", horizontal: "Center", vertical: "Center" },
    { id: "SCALE", horizontal: "Scale", vertical: "Scale" },
];

export const BoardLayoutSizingOptions: DropdownOption<string>[] = [
    { id: "FIXED", label: "Fixed" }, { id: "HUG", label: "Hug contents" }, { id: "FILL", label: "Fill container" }, { id: "RELATIVE", label: "Relative (%)" },
];

export const BoardFramePresetOptions: { id: string; label: string; width: number; height: number }[] = [
    { id: "iphone-16", label: "iPhone 16", width: 393, height: 852 },
    { id: "iphone-16-pro-max", label: "iPhone 16 Pro Max", width: 440, height: 956 },
    { id: "android", label: "Android", width: 412, height: 917 },
    { id: "ipad", label: "iPad", width: 834, height: 1194 },
    { id: "macbook", label: "MacBook Air", width: 1280, height: 832 },
    { id: "desktop", label: "Desktop", width: 1440, height: 1024 },
    { id: "slide", label: "Slide 16:9", width: 1920, height: 1080 },
    { id: "a4", label: "A4", width: 595, height: 842 },
    { id: "social-post", label: "Social post", width: 1080, height: 1080 },
    { id: "story", label: "Story", width: 1080, height: 1920 },
];

export const BoardFillTypeOptions: DropdownOption<string>[] = [
    { id: "SOLID", label: "Solid" }, { id: "GRADIENT_LINEAR", label: "Linear gradient" }, { id: "GRADIENT_RADIAL", label: "Radial gradient" },
    { id: "GRADIENT_ANGULAR", label: "Angular gradient" }, { id: "GRADIENT_DIAMOND", label: "Diamond gradient" }, { id: "IMAGE", label: "Image" },
];

export const BoardStrokeAlignOptions: DropdownOption<string>[] = [{ id: "INSIDE", label: "Inside" }, { id: "CENTER", label: "Center" }, { id: "OUTSIDE", label: "Outside" }];

export const BoardEffectTypeOptions: DropdownOption<string>[] = [
    { id: "DROP_SHADOW", label: "Drop shadow" }, { id: "INNER_SHADOW", label: "Inner shadow" }, { id: "LAYER_BLUR", label: "Layer blur" }, { id: "BACKGROUND_BLUR", label: "Background blur" },
];

export const BoardFontWeightOptions: DropdownOption<string>[] = [
    { id: "100", label: "Thin" }, { id: "200", label: "Extra light" }, { id: "300", label: "Light" }, { id: "400", label: "Regular" }, { id: "500", label: "Medium" },
    { id: "600", label: "Semi bold" }, { id: "700", label: "Bold" }, { id: "800", label: "Extra bold" }, { id: "900", label: "Black" },
];

export const BoardTextCaseOptions: DropdownOption<string>[] = [
    { id: "ORIGINAL", label: "As typed" }, { id: "UPPER", label: "UPPERCASE" }, { id: "LOWER", label: "lowercase" }, { id: "TITLE", label: "Title Case" }, { id: "SMALL_CAPS", label: "Small caps" },
];

export const BoardTextAutoResizeOptions: DropdownOption<string>[] = [{ id: "WIDTH_AND_HEIGHT", label: "Auto width" }, { id: "HEIGHT", label: "Auto height" }, { id: "NONE", label: "Fixed size" }];

export const BoardExportFormatOptions: DropdownOption<"PNG" | "JPG" | "WEBP" | "SVG" | "PDF">[] = [
    { id: "PNG", label: "PNG" }, { id: "JPG", label: "JPG" }, { id: "WEBP", label: "WebP" }, { id: "SVG", label: "SVG" }, { id: "PDF", label: "PDF" },
];
export const BoardExportScaleOptions: DropdownOption<string>[] = [{ id: "0.5", label: "0.5×" }, { id: "1", label: "1×" }, { id: "2", label: "2×" }, { id: "3", label: "3×" }, { id: "4", label: "4×" }];

/** Prototype interactions (21 §7 "Prototyping and presentation"), stored in node plugin data. */
export const BoardPrototypeTriggerOptions: DropdownOption<string>[] = [
    { id: "ON_CLICK", label: "On click" }, { id: "ON_HOVER", label: "While hovering" }, { id: "ON_PRESS", label: "While pressing" }, { id: "AFTER_DELAY", label: "After delay" }, { id: "ON_KEY", label: "Key press" },
];
export const BoardPrototypeActionOptions: DropdownOption<string>[] = [
    { id: "NAVIGATE", label: "Navigate to" }, { id: "OPEN_OVERLAY", label: "Open overlay" }, { id: "SWAP_OVERLAY", label: "Swap overlay" }, { id: "CLOSE_OVERLAY", label: "Close overlay" },
    { id: "BACK", label: "Back" }, { id: "SCROLL_TO", label: "Scroll to" }, { id: "OPEN_URL", label: "Open link" },
];
export const BoardPrototypeTransitionOptions: DropdownOption<string>[] = [
    { id: "INSTANT", label: "Instant" }, { id: "DISSOLVE", label: "Dissolve" }, { id: "MOVE_IN", label: "Move in" }, { id: "PUSH", label: "Push" }, { id: "SLIDE_IN", label: "Slide in" }, { id: "SMART_ANIMATE", label: "Smart animate" },
];
export const BoardPrototypeDirectionOptions: DropdownOption<string>[] = [{ id: "LEFT", label: "From right" }, { id: "RIGHT", label: "From left" }, { id: "UP", label: "From bottom" }, { id: "DOWN", label: "From top" }];
export const BoardPrototypeEasingOptions: DropdownOption<string>[] = [
    { id: "ease-out", label: "Ease out" }, { id: "ease-in", label: "Ease in" }, { id: "ease-in-out", label: "Ease in and out" }, { id: "linear", label: "Linear" },
];

/** Frame dev status (21 §7 Inspect, BoardFrameDevStatus). */
export const BoardFrameDevStatusOptions: DropdownOption<"DRAFT" | "IN_REVIEW" | "READY_FOR_DEV" | "CHANGED_AFTER_READY" | "DONE">[] = [
    { id: "DRAFT", label: "Draft" }, { id: "IN_REVIEW", label: "In review" }, { id: "READY_FOR_DEV", label: "Ready for dev" }, { id: "CHANGED_AFTER_READY", label: "Changed after ready" }, { id: "DONE", label: "Done" },
];

/** Code flavours in Inspect mode. */
export const BoardCodeFormatOptions: DropdownOption<"css" | "tailwind" | "jsx" | "html">[] = [
    { id: "css", label: "CSS" }, { id: "tailwind", label: "Tailwind" }, { id: "jsx", label: "React JSX" }, { id: "html", label: "HTML" },
];

/** Design variable types (values are the engine's). */
export const BoardVariableTypeOptions: DropdownOption<"COLOR" | "FLOAT" | "STRING" | "BOOLEAN">[] = [
    { id: "COLOR", label: "Color" },
    { id: "FLOAT", label: "Number" },
    { id: "STRING", label: "String" },
    { id: "BOOLEAN", label: "Boolean" },
];
