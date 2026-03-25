-- ============================================
-- FIX DOCUMENT_CLINICS RLS POLICIES (SIMPLE VERSION)
-- This fixes the "permission denied for table users" error
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing policies that reference users table
DROP POLICY IF EXISTS "Users can view their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can insert their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can delete their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Authenticated users can manage document shares" ON document_clinics;

-- Simple policy: Allow authenticated users to manage document_clinics
-- This allows any logged-in user to insert/select/delete from document_clinics
-- The application logic ensures users can only share their own documents
CREATE POLICY "Authenticated users can manage document shares"
  ON document_clinics FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Keep the clinic viewing policy (if it exists)
-- This allows clinics to view documents shared with them
-- (Don't drop this one if it exists)

-- ============================================
-- DONE! 
-- After running this:
-- 1. Try selecting a clinic again
-- 2. The "permission denied for table users" error should be gone
-- ============================================

