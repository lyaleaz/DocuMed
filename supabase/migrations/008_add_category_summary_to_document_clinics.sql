-- Add category and summary columns to document_clinics table
-- These columns store the document's category and summary when shared with a clinic

-- Add the category column
ALTER TABLE document_clinics 
ADD COLUMN IF NOT EXISTS category TEXT;

-- Add the summary column
ALTER TABLE document_clinics 
ADD COLUMN IF NOT EXISTS summary TEXT;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_document_clinics_category ON document_clinics(category);
CREATE INDEX IF NOT EXISTS idx_document_clinics_summary ON document_clinics(summary);

-- Backfill existing rows with category and summary from documents table
UPDATE document_clinics dc
SET 
  category = d.category,
  summary = d.summary
FROM documents d
WHERE dc.document_id = d.id
  AND (dc.category IS NULL OR dc.summary IS NULL)
  AND (d.category IS NOT NULL OR d.summary IS NOT NULL);

