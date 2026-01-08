-- ============================================
-- SETUP STORAGE POLICIES FOR DOCUMENTS BUCKET
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing policies if they exist (for idempotency)
DROP POLICY IF EXISTS "Users can upload their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own documents" ON storage.objects;

-- Policy 1: Allow authenticated users to upload files to their own folder
-- Files must be in a folder named with the user's ID
CREATE POLICY "Users can upload their own documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- Policy 2: Allow users to read/download their own documents
CREATE POLICY "Users can read their own documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- Policy 3: Allow users to delete their own documents
CREATE POLICY "Users can delete their own documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- ============================================
-- DONE! 
-- After running this, refresh your app and try uploading again.
-- The bucket should now show 3 policies instead of 0.
-- ============================================
