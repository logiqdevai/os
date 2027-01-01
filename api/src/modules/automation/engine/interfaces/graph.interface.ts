import { GraphEdge, GraphNode } from './rule-definition.interface';

export interface GraphIndex {
    nodes: Map<string, GraphNode>;
    outgoing: Map<string, GraphEdge[]>;
    incoming: Map<string, GraphEdge[]>;
    /** Loop node id → ids of the nodes on its "each" path (nested loops' bodies included). */
    bodies: Map<string, Set<string>>;
    /** Node id → the innermost loop whose body holds it (null = top level). */
    owner: Map<string, string | null>;
}
