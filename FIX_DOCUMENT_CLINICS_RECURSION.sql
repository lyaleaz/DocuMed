-- ============================================
-- FIX INFINITE RECURSION IN DOCUMENT_CLINICS RLS
-- This breaks the circular dependency between documents and document_clinics policies
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Drop ALL existing document_clinics policies
DROP POLICY IF EXISTS "Users can view their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can insert their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Users can delete their own document shares" ON document_clinics;
DROP POLICY IF EXISTS "Authenticated users can manage document shares" ON document_clinics;
DROP POLICY IF EXISTS "Clinics can view their document shares" ON document_clinics;

-- Step 2: Create simple policies that DON'T query the documents table
-- This breaks the recursion cycle

-- Policy 1: Users can view/insert/delete document_clinics (simple - no recursion)
-- We allow authenticated users to manage document_clinics
-- The documents table RLS will handle document-level security
CREATE POLICY "Authenticated users can manage document shares"
  ON document_clinics FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Policy 2: Clinics can view document_clinics where they are the clinic
-- This doesn't query documents table, so no recursion
CREATE POLICY "Clinics can view their document shares"
  ON document_clinics FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM clinic c
      WHERE c.id = document_clinics.clinic_id
      AND c.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- ============================================
-- VERIFICATION:
-- ============================================
-- Check policies
SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'document_clinics';

-- ============================================
-- DONE!
-- The recursion should be fixed now.
-- document_clinics policies no longer query documents table,
-- breaking the circular dependency.
-- ============================================

