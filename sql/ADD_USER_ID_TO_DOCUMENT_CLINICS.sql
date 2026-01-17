-- ============================================
-- ADD USER_ID COLUMN TO DOCUMENT_CLINICS TABLE
-- This tracks which user shared the document with the clinic
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Add user_id column if it doesn't exist
-- Note: users.id is UUID type, so user_id must also be UUID
ALTER TABLE document_clinics 
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

-- Step 2: Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_document_clinics_user_id ON document_clinics(user_id);

-- Step 3: Update existing rows to set user_id based on the document's user_id
-- This backfills existing data
-- Note: documents.user_id might be TEXT, so we need to cast it to UUID
-- Only update rows where the user_id can be successfully cast to UUID
UPDATE document_clinics dc
SET user_id = d.user_id::UUID
FROM documents d
WHERE dc.document_id = d.id
  AND dc.user_id IS NULL
  AND d.user_id IS NOT NULL
  AND d.user_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'; -- Valid UUID format

-- Step 4: Make user_id NOT NULL after backfilling (optional, but recommended)
-- Uncomment the following line if you want to enforce user_id is always set:
-- ALTER TABLE document_clinics ALTER COLUMN user_id SET NOT NULL;

-- ============================================
-- UPDATE RLS POLICIES TO USE USER_ID COLUMN
-- ============================================

-- Drop existing policies
DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'document_clinics') 
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.policyname) || ' ON document_clinics';
    END LOOP;
END $$;

-- Create helper function if it doesn't exist (from FIX_DOCUMENTS_RLS_NO_USERS_TABLE.sql)
-- Note: Returns UUID to match users.id type
CREATE OR REPLACE FUNCTION get_user_id_from_auth()
RETURNS UUID AS $$
  SELECT id FROM users 
  WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION get_user_id_from_auth() TO authenticated;

-- Policy: Users can view document shares they created
CREATE POLICY "Users can view their own document shares"
  ON document_clinics FOR SELECT
  TO authenticated
  USING (
    user_id = get_user_id_from_auth()
  );

-- Policy: Users can insert document shares (must set their own user_id)
CREATE POLICY "Users can insert their own document shares"
  ON document_clinics FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = get_user_id_from_auth()
  );

-- Policy: Users can delete document shares they created
CREATE POLICY "Users can delete their own document shares"
  ON document_clinics FOR DELETE
  TO authenticated
  USING (
    user_id = get_user_id_from_auth()
  );

-- Policy: Users can update document shares they created
CREATE POLICY "Users can update their own document shares"
  ON document_clinics FOR UPDATE
  TO authenticated
  USING (
    user_id = get_user_id_from_auth()
  )
  WITH CHECK (
    user_id = get_user_id_from_auth()
  );

-- ============================================
-- DONE! 
-- After running this:
-- 1. The user_id column will be added to document_clinics
-- 2. Existing rows will be backfilled with the document owner's user_id
-- 3. RLS policies will be updated to use the new column
-- 4. Update your application code to include user_id when inserting
-- ============================================







