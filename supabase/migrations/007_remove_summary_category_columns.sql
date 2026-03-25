-- Remove summary and category columns from documents table
-- These columns were added but are not part of the original schema

ALTER TABLE documents DROP COLUMN IF EXISTS summary;
ALTER TABLE documents DROP COLUMN IF EXISTS category;

