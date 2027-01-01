export type JsxValue = string | number | boolean;

export interface JsxTree {
    tag: string;
    attrs: Record<string, JsxValue>;
    children: (JsxTree | string)[];
}
