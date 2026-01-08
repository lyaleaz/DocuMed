# Supabase Setup Steps - Quick Fix

## Step 1: Create Storage Bucket

### In Supabase Dashboard:

1. Go to your Supabase project dashboard
2. Click on **Storage** in the left sidebar
3. Click the **"New bucket"** button (green button)
4. Fill in the form:
   - **Name**: `documents` (exactly this, case-sensitive)
   - **Public bucket**: Leave **UNCHECKED** (make it private)
   - **File size limit**: `50` MB
   - **Allowed MIME types**: Leave empty (allows all file types)
5. Click **"Create bucket"**

## Step 2: Update Documents Table Schema

You have two options:

### Option A: Run SQL Migration (Recommended)

1. Go to **SQL Editor** in Supabase Dashboard
2. Click **"New query"**
3. Copy and paste the contents of `supabase/migrations/003_alter_documents_table.sql`
4. Click **"Run"** (or press Ctrl+Enter)

### Option B: Manual Column Addition

Since your table is empty, you can also:

1. Go to **Table Editor** → `documents` table
2. Click the **"+"** button to add columns
3. Add these columns one by one:

   **Column 1:**
   - Name: `user_id`
   - Type: `int4`
   - Nullable: No
   - Default: (leave empty)
   - Foreign key: `users(id)`

   **Column 2:**
   - Name: `clinic_id`
   - Type: `int4`
   - Nullable: Yes
   - Default: (leave empty)
   - Foreign key: `clinic(id)`

   **Column 3:**
   - Name: `file_name`
   - Type: `text`
   - Nullable: No
   - Default: (leave empty)

   **Column 4:**
   - Name: `file_path`
   - Type: `text`
   - Nullable: No
   - Default: (leave empty)

   **Column 5:**
   - Name: `file_size`
   - Type: `int8`
   - Nullable: Yes
   - Default: (leave empty)

   **Column 6:**
   - Name: `file_type`
   - Type: `text`
   - Nullable: Yes
   - Default: (leave empty)

   **Column 7:**
   - Name: `uploaded_at`
   - Type: `timestamptz`
   - Nullable: Yes
   - Default: `now()`

   **Column 8:**
   - Name: `created_at`
   - Type: `timestamptz`
   - Nullable: Yes
   - Default: `now()`

4. (Optional) You can remove old columns: `name`, `date-upload`, `type` if you don't need them

## Step 3: Set Up Storage Policies

1. Go to **SQL Editor** in Supabase Dashboard
2. Run this SQL:

```sql
-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can upload their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own documents" ON storage.objects;

-- Create storage policy to allow authenticated users to upload files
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
```

## Step 4: Set Up RLS Policies for Documents Table

1. Go to **SQL Editor** in Supabase Dashboard
2. Run this SQL:

```sql
-- Enable RLS
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;

-- Create new policies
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
```

## Step 5: Test

After completing all steps:
1. Refresh your application
2. Try uploading a document
3. It should work now!

## Quick SQL Script (All-in-One)

If you prefer, you can run this single SQL script that does everything:

```sql
-- 1. Add required columns to documents table
ALTER TABLE documents 
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS clinic_id INTEGER REFERENCES clinic(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_path TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS file_size BIGINT,
  ADD COLUMN IF NOT EXISTS file_type TEXT,
  ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Copy data from old columns if they exist
UPDATE documents SET file_name = name WHERE file_name IS NULL AND name IS NOT NULL;
UPDATE documents SET file_type = type WHERE file_type IS NULL AND type IS NOT NULL;
UPDATE documents SET uploaded_at = "date-upload"::timestamp with time zone WHERE uploaded_at IS NULL AND "date-upload" IS NOT NULL;

-- Make required columns NOT NULL (only if no NULL values exist)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM documents WHERE user_id IS NULL) THEN
    ALTER TABLE documents ALTER COLUMN user_id SET NOT NULL;
  END IF;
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

-- RLS Policies for documents table
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;

CREATE POLICY "Users can view their own documents" ON documents FOR SELECT
  USING (EXISTS (SELECT 1 FROM users WHERE users.id = documents.user_id AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())));

CREATE POLICY "Users can insert their own documents" ON documents FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM users WHERE users.id = documents.user_id AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())));

CREATE POLICY "Users can delete their own documents" ON documents FOR DELETE
  USING (EXISTS (SELECT 1 FROM users WHERE users.id = documents.user_id AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())));

-- Storage policies (run this after creating the bucket)
DROP POLICY IF EXISTS "Users can upload their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own documents" ON storage.objects;

CREATE POLICY "Users can upload their own documents" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())));

CREATE POLICY "Users can read their own documents" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())));

CREATE POLICY "Users can delete their own documents" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (SELECT id::text FROM users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())));
```

**Note:** The storage bucket must be created manually in the Storage section first (Step 1), then run the storage policies part of this script.
