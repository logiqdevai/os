export interface Delegate {
    findMany(args: unknown): Promise<Record<string, any>[]>;
    findFirst(args: unknown): Promise<Record<string, any> | null>;
    create(args: unknown): Promise<Record<string, any>>;
    update(args: unknown): Promise<Record<string, any>>;
    delete(args: unknown): Promise<Record<string, any>>;
}
