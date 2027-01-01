/**
 * Result shapes of the OpenPencil tools the boards API returns as is. `BoardSession.run()` is string-keyed and the
 * engine is loaded dynamically, so these mirror the tools' own result types (@open-pencil/core src/tools/**) by hand.
 * A tool that fails validation returns `{ error }` instead (ToolError).
 */

export interface ToolError { error: string }

/** create_shape, create_connector (`nodeSummary`). */
export interface BoardNodeSummary { id: string; name: string; type: string }

/** find_nodes. */
export interface FindNodesResult { count: number; nodes: BoardNodeSummary[] }

/** query_nodes (XPath selector). */
export interface QueryNodesResult { count: number; nodes: (BoardNodeSummary & { text?: string })[] }

/** get_node: the node's JSON (type-specific fields) to the requested depth. */
export type BoardNodeJson = Record<string, unknown> & { id: string; type: string; name: string };

/** create_page. */
export interface CreatePageResult { id: string; name: string }

/** import_mermaid: created ids, the layers by Mermaid node id and the connectors by edge key. */
export interface ImportMermaidResult { ids: string[]; nodes: Record<string, string>; connectors: Record<string, string> }

/** lint_fix: the fixes applied and what is left. */
export interface LintFixResult { applied?: { nodeId: string; fix: unknown }[]; remaining?: unknown }

/** serializeGraph(): one node (with children to a depth, or their count past it) or every page. */
export interface SerializedNode { id: string; type: string; name?: string; children?: SerializedNode[] | { count: number }; [field: string]: unknown }
export type SerializedGraph = SerializedNode | null | { pages: { id: string; name: string; children: SerializedNode[] }[] };
