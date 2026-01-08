-- ============================================
-- FIX RLS POLICIES FOR DOCUMENTS TABLE
-- This works with your current schema: id, name, date-upload, type
-- Run this in Supabase SQL Editor
-- ============================================

-- Option 1: Disable RLS (if you don't need user-specific access control)
-- Uncomment the line below if you want to disable RLS completely
-- ALTER TABLE documents DISABLE ROW LEVEL SECURITY;

-- Option 2: Create policies that work without user_id column
-- Drop existing policies that require user_id
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;

-- Create simpler policies that allow all authenticated users
-- (Since there's no user_id column, we can't enforce user-specific access)

-- Allow all authenticated users to view documents
CREATE POLICY "Authenticated users can view documents"
  ON documents FOR SELECT
  TO authenticated
  USING (true);

-- Allow all authenticated users to insert documents
CREATE POLICY "Authenticated users can insert documents"
  ON documents FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Allow all authenticated users to delete documents
CREATE POLICY "Authenticated users can delete documents"
  ON documents FOR DELETE
  TO authenticated
  USING (true);

-- ============================================
-- DONE!
-- After running this, try uploading again.
-- ============================================
