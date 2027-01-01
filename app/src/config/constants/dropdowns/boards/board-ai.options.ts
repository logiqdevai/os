import type { BoardAiGenerateKind, BoardLintPreset } from "@/features/boards/interfaces/board-ai.interfaces";

export const BoardAiKindOptions: { id: BoardAiGenerateKind; label: string; hint: string }[] = [
    { id: "diagram", label: "Diagram", hint: "A flowchart, ER or architecture diagram. Paste a spec, Prisma/SQL schema or docker-compose as material." },
    { id: "wireframe", label: "Wireframe", hint: "A UI screen as editable frames and text." },
    { id: "stickies", label: "Sticky notes", hint: "Brainstorm ideas as sticky notes." },
];

export const BoardLintPresetOptions: { id: BoardLintPreset; label: string }[] = [{ id: "recommended", label: "Recommended" }, { id: "strict", label: "Strict" }, { id: "accessibility", label: "Accessibility" }];
