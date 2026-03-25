-- ============================================
-- COMPLETE SUPABASE SETUP SCRIPT
-- Run this in Supabase SQL Editor
-- ============================================

-- STEP 1: Update documents table schema
-- Add required columns if they don't exist
ALTER TABLE documents 
  ADD COLUMN IF NOT EXISTS user_id INTEGER,
  ADD COLUMN IF NOT EXISTS clinic_id INTEGER,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_path TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS file_size BIGINT,
  ADD COLUMN IF NOT EXISTS file_type TEXT,
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Copy data from old columns to new columns (if old columns exist)
DO $$ 
BEGIN
  -- Copy name to file_name
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'documents' AND column_name = 'name') THEN
    UPDATE documents SET file_name = name WHERE file_name IS NULL AND name IS NOT NULL;
  END IF;
  
  -- Copy type to file_type
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'documents' AND column_name = 'type') THEN
    UPDATE documents SET file_type = type WHERE file_type IS NULL AND type IS NOT NULL;
  END IF;
  
  -- Copy date-upload to uploaded_at
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'documents' AND column_name = 'date-upload') THEN
    UPDATE documents SET uploaded_at = "date-upload"::timestamp with time zone WHERE uploaded_at IS NULL AND "date-upload" IS NOT NULL;
  END IF;
END $$;

-- Add foreign key constraints
DO $$ 
BEGIN
  -- Add user_id foreign key if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE table_name = 'documents' 
    AND constraint_name = 'documents_user_id_fkey'
  ) THEN
    ALTER TABLE documents 
    ADD CONSTRAINT documents_user_id_fkey 
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
  
  -- Add clinic_id foreign key if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE table_name = 'documents' 
    AND constraint_name = 'documents_clinic_id_fkey'
  ) THEN
    ALTER TABLE documents 
    ADD CONSTRAINT documents_clinic_id_fkey 
    FOREIGN KEY (clinic_id) REFERENCES clinic(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Make required columns NOT NULL (only if table is empty or all rows have values)
DO $$ 
BEGIN
  -- Make user_id required
  IF NOT EXISTS (SELECT 1 FROM documents WHERE user_id IS NULL) THEN
    ALTER TABLE documents ALTER COLUMN user_id SET NOT NULL;
  END IF;
  
  -- Make file_name required
  IF NOT EXISTS (SELECT 1 FROM documents WHERE file_name IS NULL) THEN
    ALTER TABLE documents ALTER COLUMN file_name SET NOT NULL;
  END IF;
  
  -- Make file_path required
  IF NOT EXISTS (SELECT 1 FROM documents WHERE file_path = '' OR file_path IS NULL) THEN
    ALTER TABLE documents ALTER COLUMN file_path DROP DEFAULT;
    ALTER TABLE documents ALTER COLUMN file_path SET NOT NULL;
  END IF;
END $$;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_clinic_id ON documents(clinic_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_at ON documents(uploaded_at);

-- Enable RLS
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- STEP 2: Set up RLS policies for documents table
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;

CREATE POLICY "Users can view their own documents"
  ON documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = documents.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

CREATE POLICY "Users can insert their own documents"
  ON documents FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = documents.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

CREATE POLICY "Users can delete their own documents"
  ON documents FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = documents.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- STEP 3: Create storage bucket (if it doesn't exist)
-- Note: This might fail if you don't have permissions. 
-- If it fails, create the bucket manually in Storage section.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
SELECT 
  'documents',
  'documents',
  false,
  104857600, -- 100MB
  NULL
WHERE NOT EXISTS (
  SELECT 1 FROM storage.buckets WHERE id = 'documents'
);

-- STEP 4: Set up storage policies
DROP POLICY IF EXISTS "Users can upload their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own documents" ON storage.objects;

CREATE POLICY "Users can upload their own documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

CREATE POLICY "Users can read their own documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

CREATE POLICY "Users can delete their own documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
);

-- ============================================
-- DONE! 
-- If storage bucket creation failed, create it manually:
-- 1. Go to Storage section
-- 2. Click "New bucket"
-- 3. Name: "documents", Private, 50MB limit
-- ============================================
