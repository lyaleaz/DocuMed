-- Add accepted_at column to document_clinics table
-- This tracks when a clinic accepts a shared document

-- Add the accepted_at column
ALTER TABLE document_clinics 
ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP WITH TIME ZONE;

-- Create index for faster queries on accepted documents
CREATE INDEX IF NOT EXISTS idx_document_clinics_accepted_at ON document_clinics(accepted_at);

-- Policy: Clinics can update accepted_at for documents shared with them
DROP POLICY IF EXISTS "Clinics can update accepted_at for their shared documents" ON document_clinics;

CREATE POLICY "Clinics can update accepted_at for their shared documents"
  ON document_clinics FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM clinic
      WHERE clinic.id = document_clinics.clinic_id
      AND clinic.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinic
      WHERE clinic.id = document_clinics.clinic_id
      AND clinic.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- Policy: Users can view accepted_at status for their own document shares
-- (This is already covered by the existing SELECT policy, but we ensure it includes accepted_at)

