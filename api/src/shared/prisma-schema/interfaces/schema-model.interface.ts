export interface SchemaField {
  name: string;
  dbName?: string;
  kind: 'scalar' | 'enum' | 'object' | 'unsupported';
  type: string;
  isList: boolean;
  isRequired: boolean;
  isId: boolean;
  isUnique: boolean;
  hasDefaultValue: boolean;
  isUpdatedAt: boolean;
  relationFromFields: string[];
  relationToFields: string[];
  nativeType?: [string, string[]];
}

export interface SchemaModel {
  name: string;
  dbName?: string;
  fields: SchemaField[];
  uniqueFields: string[][];
}
