-- Alter existing documents table to match the expected schema
-- This migration updates the documents table structure to support the upload functionality

-- First, check if the old columns exist and handle them
DO $$ 
BEGIN
  -- If 'name' column exists, we might want to preserve data
  -- For now, we'll add new columns and drop old ones if the table is empty
  -- You can modify this if you need to migrate existing data
  
  -- Add new columns if they don't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'user_id') THEN
    ALTER TABLE documents ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'clinic_id') THEN
    ALTER TABLE documents ADD COLUMN clinic_id INTEGER REFERENCES clinic(id) ON DELETE SET NULL;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'file_name') THEN
    ALTER TABLE documents ADD COLUMN file_name TEXT;
    -- If 'name' column exists, copy its data to file_name
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'documents' AND column_name = 'name') THEN
      UPDATE documents SET file_name = name WHERE file_name IS NULL;
    END IF;
    ALTER TABLE documents ALTER COLUMN file_name SET NOT NULL;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'file_path') THEN
    ALTER TABLE documents ADD COLUMN file_path TEXT NOT NULL DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'file_size') THEN
    ALTER TABLE documents ADD COLUMN file_size BIGINT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'file_type') THEN
    ALTER TABLE documents ADD COLUMN file_type TEXT;
    -- If 'type' column exists, copy its data to file_type
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'documents' AND column_name = 'type') THEN
      UPDATE documents SET file_type = type WHERE file_type IS NULL;
    END IF;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'uploaded_at') THEN
    ALTER TABLE documents ADD COLUMN uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    -- If 'date-upload' column exists, copy its data to uploaded_at
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'documents' AND column_name = 'date-upload') THEN
      UPDATE documents SET uploaded_at = ("date-upload"::timestamp with time zone) 
      WHERE uploaded_at IS NULL;
    END IF;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'documents' AND column_name = 'created_at') THEN
    ALTER TABLE documents ADD COLUMN created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
  END IF;
  
  -- Make user_id required (if table is empty or all rows have user_id)
  IF EXISTS (SELECT 1 FROM information_schema.columns 
             WHERE table_name = 'documents' AND column_name = 'user_id' 
             AND is_nullable = 'YES') THEN
    -- Only make it NOT NULL if all existing rows have a user_id
    IF NOT EXISTS (SELECT 1 FROM documents WHERE user_id IS NULL) THEN
      ALTER TABLE documents ALTER COLUMN user_id SET NOT NULL;
    END IF;
  END IF;
  
  -- Make file_path required (if table is empty or all rows have file_path)
  IF EXISTS (SELECT 1 FROM information_schema.columns 
             WHERE table_name = 'documents' AND column_name = 'file_path' 
             AND column_default IS NOT NULL) THEN
    -- Remove default and make it required if all rows have file_path
    IF NOT EXISTS (SELECT 1 FROM documents WHERE file_path = '' OR file_path IS NULL) THEN
      ALTER TABLE documents ALTER COLUMN file_path DROP DEFAULT;
      ALTER TABLE documents ALTER COLUMN file_path SET NOT NULL;
    END IF;
  END IF;
  
END $$;

-- Create indexes if they don't exist
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_clinic_id ON documents(clinic_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_at ON documents(uploaded_at);

-- Enable RLS if not already enabled
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Drop old policies if they exist and create new ones
DROP POLICY IF EXISTS "Users can view their own documents" ON documents;
DROP POLICY IF EXISTS "Users can insert their own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON documents;

-- Create new RLS policies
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

-- Optional: Drop old columns if they're no longer needed
-- Uncomment these if you want to remove the old columns after migration
-- ALTER TABLE documents DROP COLUMN IF EXISTS "name";
-- ALTER TABLE documents DROP COLUMN IF EXISTS "date-upload";
-- ALTER TABLE documents DROP COLUMN IF EXISTS "type";
