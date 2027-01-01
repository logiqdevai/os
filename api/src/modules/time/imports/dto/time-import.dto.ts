import { z } from 'zod';

export const UploadTimeImportSchema = z.object({
    file_name: z.string().max(200).optional().describe('Original file name, shown in the import history. Defaults to `time.csv`.'),
    csv: z.string().min(1).max(5_300_000).describe('The CSV file content as text (UTF-8, comma-separated, header row first, at most 10,000 data rows).'),
});

export const TimeImportMappingSchema = z.object({
    columns: z.record(z.string(), z.string()).meta({ description: 'Column mapping: CSV header name → target field key (see the import fields endpoint). Columns left out are ignored.', example: { Date: 'date', Hours: 'hours', Project: 'project', Email: 'email' } }),
});
