-- ============================================
-- UPDATE STORAGE POLICIES FOR CLINICS
-- This allows clinics to read documents shared with them
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing clinic policy if it exists
DROP POLICY IF EXISTS "Clinics can read documents shared with them" ON storage.objects;

-- Policy: Allow clinics to read documents that are shared with them
-- A document is shared with a clinic if there's a record in document_clinics table
CREATE POLICY "Clinics can read documents shared with them"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents' AND
  EXISTS (
    SELECT 1 
    FROM document_clinics dc
    JOIN documents d ON d.id = dc.document_id
    JOIN clinic c ON c.id = dc.clinic_id
    WHERE (
      -- Match file path (handle both formats: full path or just filename)
      d.file_path = storage.objects.name
      OR storage.objects.name LIKE '%' || d.file_path
      OR d.file_path LIKE '%' || storage.objects.name
      OR storage.objects.name = split_part(d.file_path, '/', -1)
    )
    AND c.email = (SELECT email FROM auth.users WHERE id = auth.uid())
  )
);

-- ============================================
-- DONE! Clinics can now download documents shared with them.
-- ============================================
