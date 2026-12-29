-- 17: external storage providers and full-text search of file contents are not on the roadmap.
-- Drops the unused connection table, provider columns and the documents full-text search pieces.

-- Full-text search on documents
DROP TRIGGER IF EXISTS documents_fts ON "documents";
DROP FUNCTION IF EXISTS fts_documents();
DROP INDEX IF EXISTS "documents_search_vector_idx";
ALTER TABLE "documents" DROP COLUMN "search_text",
DROP COLUMN "search_vector";

-- External storage
ALTER TABLE "document_versions" DROP CONSTRAINT "document_versions_storage_connection_id_fkey";
DROP INDEX "document_versions_storage_connection_id_idx";
ALTER TABLE "document_versions" DROP COLUMN "storage_provider",
DROP COLUMN "storage_connection_id",
DROP COLUMN "external_file_id",
DROP COLUMN "extracted_text";

ALTER TABLE "document_settings" DROP COLUMN "full_text_extraction_enabled",
DROP COLUMN "default_storage_provider";

DROP TABLE "document_storage_connections";

DROP TYPE "DocumentStorageConnectionStatus";
DROP TYPE "DocumentStorageProvider";
