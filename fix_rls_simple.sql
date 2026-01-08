-- ============================================
-- SIMPLE RLS FIX FOR DOCUMENTS TABLE
-- This allows authenticated users to insert/read/delete
-- Works with your current schema: id, name, date-upload, type
-- ============================================

-- First, drop all existing policies
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;
DROP POLICY IF EXISTS "Authenticated users can view documents" ON documents;
DROP POLICY IF EXISTS "Authenticated users can insert documents" ON documents;
DROP POLICY IF EXISTS "Authenticated users can delete documents" ON documents;

-- Make sure RLS is enabled
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Create simple policies that allow all authenticated users
-- (No user_id column, so we can't filter by user)

CREATE POLICY "Allow authenticated users to view documents"
  ON documents FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow authenticated users to insert documents"
  ON documents FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete documents"
  ON documents FOR DELETE
  TO authenticated
  USING (true);

-- ============================================
-- DONE! Now try uploading again.
-- ============================================
