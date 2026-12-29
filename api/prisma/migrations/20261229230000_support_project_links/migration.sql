-- Optional project (and through it the client) on support inboxes and knowledge-base articles.
ALTER TABLE "support_inboxes" ADD COLUMN "project_id" TEXT;
ALTER TABLE "knowledge_articles" ADD COLUMN "project_id" TEXT;

CREATE INDEX "support_inboxes_project_id_idx" ON "support_inboxes"("project_id");
CREATE INDEX "knowledge_articles_project_id_idx" ON "knowledge_articles"("project_id");

ALTER TABLE "support_inboxes" ADD CONSTRAINT "support_inboxes_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
