export const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<any>;
