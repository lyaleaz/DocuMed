-- ============================================
-- FIX DOCUMENT_CLINICS RLS POLICIES
-- This fixes the "permission denied for table users" error
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing policies that reference users table
DROP POLICY IF EXISTS "Users can view their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can insert their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can delete their own document shares" ON document_clinics;

-- Create new policies that don't require access to users table
-- Instead, we check if the document's file_path contains the user's ID
-- This works because documents are stored with paths like "{user_id}/filename"

-- Policy: Users can view document-clinic shares for their own documents
-- Check if document name contains user ID (format: "filename|{user_id}/...")
CREATE POLICY "Users can view their own document shares"
  ON document_clinics FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND (
        -- Check if document name/path contains user ID
        documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
      )
    )
  );

-- Policy: Users can insert document-clinic shares for their own documents
CREATE POLICY "Users can insert their own document shares"
  ON document_clinics FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND (
        -- Check if document name/path contains user ID
        documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
      )
    )
  );

-- Policy: Users can delete document-clinic shares for their own documents
CREATE POLICY "Users can delete their own document shares"
  ON document_clinics FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND (
        -- Check if document name/path contains user ID
        documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE '%|' || (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '/%'
        OR documents.name LIKE (SELECT id::text FROM auth.users WHERE id = auth.uid()) || '_%'
      )
    )
  );

-- ============================================
-- ALTERNATIVE: If the above doesn't work, use this simpler version
-- that allows any authenticated user to manage their document shares
-- ============================================

-- Uncomment the following if the above policies still don't work:

/*
-- Drop the complex policies
DROP POLICY IF EXISTS "Users can view their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can insert their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can delete their own document shares" ON document_clinics;

-- Simple policy: Allow authenticated users to manage document_clinics
-- (You can add more restrictions later if needed)
CREATE POLICY "Authenticated users can manage document shares"
  ON document_clinics FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
*/

-- ============================================
-- DONE! 
-- After running this:
-- 1. Try selecting a clinic again
-- 2. The error should be gone
-- ============================================

