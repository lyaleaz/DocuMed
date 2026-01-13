-- ============================================
-- ADD CATEGORY AND SUMMARY COLUMNS TO DOCUMENT_CLINICS TABLE
-- This allows storing the document's category and summary when shared with clinics
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Add the category column if it doesn't exist
ALTER TABLE document_clinics 
ADD COLUMN IF NOT EXISTS category TEXT;

-- Step 2: Add the summary column if it doesn't exist
ALTER TABLE document_clinics 
ADD COLUMN IF NOT EXISTS summary TEXT;

-- Step 3: Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_document_clinics_category ON document_clinics(category);
CREATE INDEX IF NOT EXISTS idx_document_clinics_summary ON document_clinics(summary);

-- Step 4: Backfill existing rows with category and summary from documents table
-- This updates any existing document_clinics records that have NULL category/summary
UPDATE document_clinics dc
SET 
  category = d.category,
  summary = d.summary
FROM documents d
WHERE dc.document_id = d.id
  AND (dc.category IS NULL OR dc.summary IS NULL)
  AND (d.category IS NOT NULL OR d.summary IS NOT NULL);

-- ============================================
-- DONE!
-- After running this:
-- 1. The category and summary columns will be added to document_clinics
-- 2. Existing rows will be backfilled with values from the documents table
-- 3. Future shares will automatically include category and summary
-- ============================================

