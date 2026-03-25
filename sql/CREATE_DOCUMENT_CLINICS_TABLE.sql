-- ============================================
-- CREATE DOCUMENT_CLINICS TABLE
-- Copy and paste ALL of this into Supabase SQL Editor
-- This table allows documents to be shared with multiple clinics
-- ============================================

-- Create the junction table for documents and clinics
CREATE TABLE IF NOT EXISTS document_clinics (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  shared_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(document_id, clinic_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_document_clinics_document_id ON document_clinics(document_id);
CREATE INDEX IF NOT EXISTS idx_document_clinics_clinic_id ON document_clinics(clinic_id);

-- Enable RLS
ALTER TABLE document_clinics ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can insert their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can delete their own document shares" ON document_clinics;

-- Create RLS policies
CREATE POLICY "Users can view their own document shares"
  ON document_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id IN (
        SELECT id FROM users 
        WHERE users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
      )
    )
  );

CREATE POLICY "Users can insert their own document shares"
  ON document_clinics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id IN (
        SELECT id FROM users 
        WHERE users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
      )
    )
  );

CREATE POLICY "Users can delete their own document shares"
  ON document_clinics FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id IN (
        SELECT id FROM users 
        WHERE users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
      )
    )
  );

-- ============================================
-- DONE! The table is now created.
-- Users can now select clinics to share documents with when uploading.
-- ============================================







