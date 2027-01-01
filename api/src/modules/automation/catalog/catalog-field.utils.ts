import { CatalogField } from './interfaces/trigger-catalog.interface';

export const catalogField = (path: string, label: string, type: CatalogField['type'] = 'string'): CatalogField => ({ path, label, type });
