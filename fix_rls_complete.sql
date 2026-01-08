-- ============================================
-- COMPLETE RLS FIX FOR DOCUMENTS TABLE
-- This ensures authenticated users can insert after login
-- ============================================

-- Step 1: Drop ALL existing policies (clean slate)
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

-- Step 3: Create policies that work for authenticated users
-- These policies allow any authenticated user (logged in) to insert/read/delete

-- Policy for SELECT (viewing documents)
CREATE POLICY "authenticated_users_select_documents"
  ON documents FOR SELECT
  TO authenticated
  USING (true);

-- Policy for INSERT (adding documents) - This is the one that's failing
CREATE POLICY "authenticated_users_insert_documents"
  ON documents FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Policy for DELETE (removing documents)
CREATE POLICY "authenticated_users_delete_documents"
  ON documents FOR DELETE
  TO authenticated
  USING (true);

-- Step 4: Also allow service_role (for admin operations if needed)
-- This is optional but can help with debugging
CREATE POLICY "service_role_all_access"
  ON documents FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================
-- VERIFICATION QUERIES (run these to check):
-- ============================================

-- Check if RLS is enabled
-- SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'documents';

-- Check existing policies
-- SELECT * FROM pg_policies WHERE tablename = 'documents';

-- ============================================
-- DONE! 
-- After running this:
-- 1. Make sure you're logged in to your app
-- 2. Try uploading again
-- 3. Check the documents table - you should see the new row
-- ============================================
