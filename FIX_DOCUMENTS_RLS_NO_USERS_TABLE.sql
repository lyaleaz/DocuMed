-- ============================================
-- FIX DOCUMENTS RLS POLICIES (NO USERS TABLE ACCESS)
-- This fixes the "permission denied for table users" error
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Drop ALL existing policies on documents table
DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'documents') 
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.policyname) || ' ON documents';
    END LOOP;
END $$;

-- Step 2: Make sure RLS is enabled
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Step 3: Create a helper function to get user ID from auth.users
-- This function uses SECURITY DEFINER to bypass RLS on users table
CREATE OR REPLACE FUNCTION get_user_id_from_auth()
RETURNS INTEGER AS $$
  SELECT id FROM users 
  WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Step 4: Create policies that use the helper function
-- This avoids direct access to the users table from RLS policies

-- Policy: Users can view their own documents
CREATE POLICY "Users can view their own documents"
  ON documents FOR SELECT
  TO authenticated
  USING (
    documents.user_id = get_user_id_from_auth()
  );

-- Policy: Users can insert their own documents
CREATE POLICY "Users can insert their own documents"
  ON documents FOR INSERT
  TO authenticated
  WITH CHECK (
    documents.user_id = get_user_id_from_auth()
  );

-- Policy: Users can delete their own documents
CREATE POLICY "Users can delete their own documents"
  ON documents FOR DELETE
  TO authenticated
  USING (
    documents.user_id = get_user_id_from_auth()
  );

-- Policy: Users can update their own documents
CREATE POLICY "Users can update their own documents"
  ON documents FOR UPDATE
  TO authenticated
  USING (
    documents.user_id = get_user_id_from_auth()
  )
  WITH CHECK (
    documents.user_id = get_user_id_from_auth()
  );

-- ============================================
-- ALSO FIX DOCUMENT_CLINICS TABLE RLS
-- ============================================

-- Drop existing policies on document_clinics
DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'document_clinics') 
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.policyname) || ' ON document_clinics';
    END LOOP;
END $$;

-- Make sure RLS is enabled
ALTER TABLE document_clinics ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view document shares for their own documents
CREATE POLICY "Users can view their own document shares"
  ON document_clinics FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id = get_user_id_from_auth()
    )
  );

-- Policy: Users can insert document shares for their own documents
CREATE POLICY "Users can insert their own document shares"
  ON document_clinics FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id = get_user_id_from_auth()
    )
  );

-- Policy: Users can delete document shares for their own documents
CREATE POLICY "Users can delete their own document shares"
  ON document_clinics FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM documents 
      WHERE documents.id = document_clinics.document_id
      AND documents.user_id = get_user_id_from_auth()
    )
  );

-- ============================================
-- GRANT PERMISSIONS ON HELPER FUNCTION
-- ============================================
GRANT EXECUTE ON FUNCTION get_user_id_from_auth() TO authenticated;

-- ============================================
-- DONE! 
-- After running this:
-- 1. Make sure you're logged in to your app
-- 2. Try uploading a document again
-- 3. The "permission denied for table users" error should be fixed
-- ============================================

