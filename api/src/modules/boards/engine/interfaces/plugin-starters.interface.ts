import { BoardPluginPlacement } from 'generated/prisma';
import { PluginInputSpec } from '../../dto/board-extensions.dto';

/**
 * 21 §28 — built-in starter plugins an organization admin can install (GET /boards/plugins/starters). They are plain
 * Figma Plugin API scripts with typed inputs, run by the same isolated script worker as organization plugins: globals
 * `figma`, `inputs`, `selection` (node ids) and `console`.
 */
export interface PluginStarter {
    key: string;
    name: string;
    description: string;
    icon: string;
    placement: BoardPluginPlacement;
    inputs: PluginInputSpec[];
    code: string;
}
