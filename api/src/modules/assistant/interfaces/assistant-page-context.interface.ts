export interface CompiledRoute {
    pattern: string;
    regex: RegExp;
    params: string[];
    literals: number;
}
