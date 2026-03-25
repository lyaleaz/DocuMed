-- Create junction table for many-to-many relationship between documents and clinics
-- This allows one document to be shared with multiple clinics

CREATE TABLE IF NOT EXISTS document_clinics (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  shared_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(document_id, clinic_id) -- Prevent duplicate shares
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_document_clinics_document_id ON document_clinics(document_id);
CREATE INDEX IF NOT EXISTS idx_document_clinics_clinic_id ON document_clinics(clinic_id);

-- Enable RLS (Row Level Security)
ALTER TABLE document_clinics ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view document-clinic shares for their own documents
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

-- Policy: Users can insert document-clinic shares for their own documents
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

-- Policy: Users can delete document-clinic shares for their own documents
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
