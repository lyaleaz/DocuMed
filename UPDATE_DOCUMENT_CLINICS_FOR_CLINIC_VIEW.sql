-- ============================================
-- UPDATE DOCUMENT_CLINICS TABLE FOR CLINIC VIEW
-- This allows clinics to view documents shared with them
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing policy if it exists to avoid conflicts
DROP POLICY IF EXISTS "Clinics can view documents shared with them" ON document_clinics;

-- Add policy for clinics to view document_clinics records where they are the clinic
CREATE POLICY "Clinics can view documents shared with them"
  ON document_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinic 
      WHERE clinic.id = document_clinics.clinic_id
      AND clinic.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- Drop existing policy if it exists to avoid conflicts
DROP POLICY IF EXISTS "Clinics can view documents shared with them" ON documents;

-- Allow clinics to view the actual documents that are shared with them
CREATE POLICY "Clinics can view documents shared with them"
  ON documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM document_clinics
      JOIN clinic ON clinic.id = document_clinics.clinic_id
      WHERE document_clinics.document_id = documents.id
      AND clinic.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- ============================================
-- DONE! Clinics can now view documents shared with them.
-- ============================================
