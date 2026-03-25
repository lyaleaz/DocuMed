-- ============================================
-- CREATE RLS POLICY FOR DOCUMENTS TABLE
-- Users can view documents only if they belong to a clinic
-- that is linked to the document via document_clinics
-- ============================================
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Ensure RLS is enabled on documents table
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Step 2: Drop existing SELECT policies on documents table
-- (We'll replace them with the new clinic-based policy)
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can view documents from their clinics" ON documents;
DROP POLICY IF EXISTS "Clinics can view documents from joined users" ON documents;
DROP POLICY IF EXISTS "authenticated_users_select_documents" ON documents;
DROP POLICY IF EXISTS "Allow authenticated users to view documents" ON documents;
DROP POLICY IF EXISTS "Authenticated users can view documents" ON documents;

-- Step 3: Create the new RLS policy for SELECT
-- This policy allows users to see documents only when:
-- - The user belongs to a clinic (via user_clinics)
-- - AND that clinic is linked to the document (via document_clinics)
-- - In other words: user_clinics.clinic_id = document_clinics.clinic_id
-- Note: user_clinics.user_id is UUID (matches auth.uid()), documents.user_id is INTEGER
CREATE POLICY "Users can view documents from their clinics"
  ON documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM user_clinics uc
      INNER JOIN document_clinics dc ON uc.clinic_id = dc.clinic_id
      INNER JOIN users u ON u.id = documents.user_id
      WHERE uc.user_id = auth.uid()::uuid
      AND u.email = (SELECT email FROM auth.users WHERE id = auth.uid())
      AND dc.document_id = documents.id
    )
  );

-- Step 4: Create policy for clinics to view documents
-- Clinics can only see documents from users who have JOINED that clinic
-- This means:
-- - The document is linked to the clinic (via document_clinics)
-- - AND the user who uploaded the document has joined that clinic (via user_clinics)
-- Note: Links via email - clinic email matches auth user, then finds users by email who joined via user_clinics
CREATE POLICY "Clinics can view documents from joined users"
  ON documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM clinic c
      INNER JOIN document_clinics dc ON c.id = dc.clinic_id
      INNER JOIN users u ON u.id = documents.user_id
      INNER JOIN user_clinics uc ON dc.clinic_id = uc.clinic_id
      WHERE c.email = (SELECT email FROM auth.users WHERE id = auth.uid())
      AND uc.user_id IN (
        SELECT id::uuid FROM auth.users WHERE email = u.email
      )
      AND dc.document_id = documents.id
    )
  );

-- ============================================
-- OPTIONAL: If you also want users to see their own documents
-- (documents they uploaded themselves), uncomment the following:
-- ============================================
/*
CREATE POLICY "Users can view their own documents"
  ON documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = documents.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
*/

-- ============================================
-- VERIFICATION QUERIES (run these to check):
-- ============================================

-- Check if RLS is enabled
SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'documents';

-- Check existing policies
SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'documents';

-- Test query (should only return documents where user belongs to a linked clinic)
-- Note: This will only work if you're authenticated and have clinic relationships
-- SELECT * FROM documents;

-- ============================================
-- DONE!
-- After running this:
-- 1. Regular users will only be able to see documents that are linked to clinics they belong to
-- 2. Clinics will only be able to see documents from users who have JOINED that clinic
-- 3. The policy checks for matching clinic_id between user_clinics and document_clinics
-- 4. If you want users to also see their own documents, uncomment the optional policy above
-- ============================================







