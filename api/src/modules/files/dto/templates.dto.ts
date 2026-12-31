import { DocumentScope, FolderTemplateTarget } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

const FOLDER_NAME = /^[^\\/:*?"<>|]+$/;

/** One node of a folder template tree (17 §7). */
export interface FolderTemplateNode {
    name: string;
    customer_visible?: boolean;
    children?: FolderTemplateNode[];
}

export const FolderTemplateNodeSchema: z.ZodType<FolderTemplateNode> = z.lazy(() =>
    z.object({
        name: z.string().trim().min(1).max(120).regex(FOLDER_NAME, 'Folder names cannot contain \\ / : * ? " < > |').describe('Folder name, 1–120 characters, without \\ / : * ? " < > |.'),
        customer_visible: z.boolean().optional().describe('Whether the folder is visible to customers in the Customer Portal.'),
        children: z.array(FolderTemplateNodeSchema).max(50).optional().describe('Subfolders of this folder, up to 50.'),
    }),
);

export const CreateFolderTemplateSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Name of the template, 1–120 characters.'),
    description: z.string().max(1000).nullish().describe('What the template is for, up to 1000 characters.'),
    target: z.nativeEnum(FolderTemplateTarget).default(FolderTemplateTarget.ORGANIZATION).describe('What the template is meant for: `PROJECT_TYPE`, `CUSTOMER`, `EMPLOYEE` or `ORGANIZATION`. Defaults to `ORGANIZATION`.'),
    project_type_id: z.string().uuid().nullish().describe('ID of the project type the template belongs to (UUID), for `PROJECT_TYPE` templates.'),
    structure: z.array(FolderTemplateNodeSchema).min(1).max(50).describe('Top-level folders of the tree, 1–50, each with optional nested `children`.'),
    is_default: z.boolean().optional().describe('Marks the template as a default; default templates are listed first.'),
});
export type CreateFolderTemplateInput = z.infer<typeof CreateFolderTemplateSchema>;
// Built without the create default so a partial update that leaves out `target` keeps the stored one.
export const UpdateFolderTemplateSchema = CreateFolderTemplateSchema.extend({
    target: z.nativeEnum(FolderTemplateTarget).describe('What the template is meant for: `PROJECT_TYPE`, `CUSTOMER`, `EMPLOYEE` or `ORGANIZATION`. Leave out to keep the current target.'),
}).partial();
export type UpdateFolderTemplateInput = z.infer<typeof UpdateFolderTemplateSchema>;

export const ApplyFolderTemplateSchema = z.object({
    /** Folder the new tree is created in; omit for the top level. */
    parent_folder_id: z.string().uuid().optional().describe('ID of the folder the tree is created in (UUID). Omit to create it at the top level.'),
    /** Name of the root folder that holds the template's folders; omit to create the template's folders directly in the parent. */
    root_name: z.string().trim().min(1).max(120).regex(FOLDER_NAME).optional().describe("Name of a new root folder that holds the template's folders. Omit to create the template's top-level folders directly in the parent."),
    project_id: z.string().uuid().optional().describe('ID of the project to link the top-level folders to (UUID).'),
    company_id: z.string().uuid().optional().describe('ID of the customer (CRM company) to link the top-level folders to (UUID).'),
});
export type ApplyFolderTemplateInput = z.infer<typeof ApplyFolderTemplateSchema>;

export const TemplateQuerySchema = BaseListQuerySchema.extend({ archived: boolish.describe('`true` lists archived templates instead of live ones. Defaults to `false`.') });
export type TemplateQuery = z.infer<typeof TemplateQuerySchema>;

/** Placeholder of a document template: `{{key}}` in the body. */
export const TemplateVariableSchema = z.object({
    key: z.string().regex(/^[a-zA-Z][\w.]{0,59}$/, 'Keys use letters, digits, _ and .').meta({ description: 'Placeholder key as written in the body (`{{client.name}}`): starts with a letter, then letters, digits, `_` or `.`, up to 60 characters.', example: 'client.name' }),
    label: z.string().max(120).optional().describe('Human-readable name of the value, used in error messages. Up to 120 characters.'),
    required: z.boolean().optional().describe('Whether a value must be given (or a `default` set) to generate a document.'),
    default: z.string().max(2000).optional().describe('Value used when none is given. Up to 2000 characters.'),
});
export type TemplateVariable = z.infer<typeof TemplateVariableSchema>;

export const CreateDocumentTemplateSchema = z.object({
    /** Existing text document (Markdown, plain text, HTML, CSV, JSON) whose current version becomes the template body. */
    document_id: z.string().uuid().describe('ID of the text document whose current version becomes the template body (UUID).'),
    name: z.string().trim().min(1).max(160).describe('Name of the template, 1–160 characters.'),
    description: z.string().max(1000).nullish().describe('What the template is for, up to 1000 characters.'),
    category_id: z.string().uuid().nullish().describe('ID of the category given to generated documents (UUID).'),
    folder_id: z.string().uuid().nullish().describe('ID of the default folder for generated documents (UUID). You need access to it.'),
    scope: z.nativeEnum(DocumentScope).optional().describe('Document scope of the template, such as `ORGANIZATION`, `PROJECT` or `CUSTOMER`.'),
    /** Omit to detect the {{placeholders}} in the body. */
    variables: z.array(TemplateVariableSchema).max(100).optional().describe('Declared placeholders, up to 100. Omit to detect them from the body.'),
});
export type CreateDocumentTemplateInput = z.infer<typeof CreateDocumentTemplateSchema>;
export const UpdateDocumentTemplateSchema = CreateDocumentTemplateSchema.omit({ document_id: true }).partial().extend({
    /** Point the template at the current version of this document (e.g. after editing the body). */
    document_id: z.string().uuid().optional().describe('ID of a text document whose current version becomes the new template body (UUID).'),
});
export type UpdateDocumentTemplateInput = z.infer<typeof UpdateDocumentTemplateSchema>;

export const GenerateDocumentSchema = z.object({
    values: z.record(z.string(), z.string().max(20_000)).default({}).meta({ description: 'Placeholder values keyed by variable key, each up to 20,000 characters.', example: { 'client.name': 'Acme Ltd', start_date: '2027-01-15' } }),
    title: z.string().trim().min(1).max(255).optional().describe("Title of the new document, 1–255 characters. Defaults to the template name followed by today's date."),
    folder_id: z.string().uuid().optional().describe("ID of the folder to file the document in (UUID). Defaults to the template's folder."),
    project_id: z.string().uuid().optional().describe('ID of the project to link the document to (UUID).'),
    company_id: z.string().uuid().optional().describe('ID of the customer (CRM company) to link the document to (UUID).'),
});
export type GenerateDocumentInput = z.infer<typeof GenerateDocumentSchema>;
