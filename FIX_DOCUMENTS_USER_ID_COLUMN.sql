-- ============================================
-- FIX DOCUMENTS TABLE USER_ID COLUMN
-- This fixes the user_id column type and adds foreign key relationship
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Check current user_id column type
-- If it's TEXT, we need to convert it to INTEGER

DO $$
BEGIN
  -- Check if user_id column exists and is TEXT type
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'documents' 
    AND column_name = 'user_id' 
    AND data_type = 'text'
  ) THEN
    -- Convert TEXT to INTEGER
    -- First, update NULL values (we'll need to handle these separately)
    -- Then alter the column type
    
    -- Create a temporary column
    ALTER TABLE documents ADD COLUMN IF NOT EXISTS user_id_new INTEGER;
    
    -- Try to convert existing values (if any)
    -- Note: This will fail if there are non-numeric values, so we set them to NULL
    UPDATE documents 
    SET user_id_new = CASE 
      WHEN user_id ~ '^[0-9]+$' THEN user_id::INTEGER 
      ELSE NULL 
    END;
    
    -- Drop old column
    ALTER TABLE documents DROP COLUMN user_id;
    
    -- Rename new column
    ALTER TABLE documents RENAME COLUMN user_id_new TO user_id;
  END IF;
  
  -- If column doesn't exist, create it
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'documents' 
    AND column_name = 'user_id'
  ) THEN
    ALTER TABLE documents ADD COLUMN user_id INTEGER;
  END IF;
END $$;

-- Step 2: Add foreign key constraint if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE table_name = 'documents' 
    AND constraint_name = 'documents_user_id_fkey'
  ) THEN
    ALTER TABLE documents 
    ADD CONSTRAINT documents_user_id_fkey 
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Step 3: Create index if it doesn't exist
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);

-- Step 4: Verify the column type
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns 
WHERE table_name = 'documents' 
AND column_name = 'user_id';

-- ============================================
-- DONE!
-- The user_id column should now be INTEGER with a foreign key to users(id)
-- ============================================

