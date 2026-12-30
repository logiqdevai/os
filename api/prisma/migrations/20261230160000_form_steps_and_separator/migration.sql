-- 15 §5: multi-step forms (step break) and a separator line in CustomForm.fields_schema.
ALTER TYPE "CustomFormFieldType" ADD VALUE 'PAGE_BREAK';
ALTER TYPE "CustomFormFieldType" ADD VALUE 'DIVIDER';
