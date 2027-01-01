import { BlockDefinition } from './block-catalog.interface';
import { McpTool } from '@/core/mcp/mcp.registry';

export interface ResolvedBlock {
    def: BlockDefinition;
    /** The MCP tool the block runs through (tool blocks and curated module blocks). */
    tool?: McpTool;
    destructive: boolean;
}
