-- 21 Boards: document epoch (bumped when a version restore replaces the document; open tabs reload)
ALTER TABLE "boards" ADD COLUMN "document_epoch" INTEGER NOT NULL DEFAULT 0;
