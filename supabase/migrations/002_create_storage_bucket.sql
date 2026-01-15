-- Create storage bucket for documents
-- This migration creates the storage bucket and policies for document management

-- Note: For local development, the bucket is configured in supabase/config.toml
-- For production, create the bucket manually in Supabase Dashboard or use Supabase CLI

-- Insert bucket into storage.buckets table (if not exists)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
SELECT 
  'documents',
  'documents',
  false, -- Private bucket
  104857600, -- 100MB limit (100 * 1024 * 1024)
  NULL -- Allow all file types
WHERE NOT EXISTS (
  SELECT 1 FROM storage.buckets WHERE id = 'documents'
);

-- Drop existing policies if they exist (for idempotency)
DROP POLICY IF EXISTS "Users can upload their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own documents" ON storage.objects;

-- Create storage policy to allow authenticated users to upload files to their own folder
CREATE POLICY "Users can upload their own documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- Create storage policy to allow users to read their own documents
CREATE POLICY "Users can read their own documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- Create storage policy to allow users to delete their own documents
CREATE POLICY "Users can delete their own documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);
