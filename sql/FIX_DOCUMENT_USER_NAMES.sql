-- ============================================
-- FIX DOCUMENT USER NAMES
-- This script fixes the linkage between documents and users
-- by ensuring documents.user_id (TEXT) properly matches users.id (INTEGER)
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Verify the schema
-- Check data types of users.id and documents.user_id
SELECT 
    'users.id' as column_info,
    data_type,
    column_name
FROM information_schema.columns
WHERE table_name = 'users' AND column_name = 'id'
UNION ALL
SELECT 
    'documents.user_id' as column_info,
    data_type,
    column_name
FROM information_schema.columns
WHERE table_name = 'documents' AND column_name = 'user_id';

-- Step 2: Show current status of document-user linkages
-- This helps identify which documents need fixing
SELECT 
    'BEFORE FIX' as status,
    COUNT(*) as total_documents,
    COUNT(CASE WHEN d.user_id IS NULL OR d.user_id = '' THEN 1 END) as missing_user_id,
    COUNT(CASE WHEN d.user_id IS NOT NULL AND d.user_id != '' AND u.id IS NULL THEN 1 END) as invalid_user_id,
    COUNT(CASE WHEN d.user_id IS NOT NULL AND d.user_id != '' AND u.id IS NOT NULL THEN 1 END) as valid_user_id
FROM documents d
LEFT JOIN users u ON (
    -- Match by converting documents.user_id (TEXT) to INTEGER to match users.id
    d.user_id ~ '^[0-9]+$' AND u.id::integer = d.user_id::integer
    OR
    -- Also try direct text match
    u.id::text = d.user_id
);

-- Step 3: Fix documents where user_id is a valid integer string but doesn't match
-- Update user_id to NULL for documents where user_id doesn't match any user
UPDATE documents d
SET user_id = NULL
WHERE d.user_id IS NOT NULL
  AND d.user_id != ''
  AND d.user_id ~ '^[0-9]+$'  -- Is a valid integer string
  AND NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.id::integer = d.user_id::integer
  );

-- Step 4: For documents with NULL user_id, we can't automatically fix them
-- because we don't have enough context to match them to users.
-- These documents will need to be fixed manually or through the application.
-- However, we can identify them:

-- Show documents with NULL or invalid user_id that need manual fixing
SELECT 
    d.id as document_id,
    d.name as document_name,
    d.user_id as current_user_id,
    d."date-upload" as upload_date,
    'Needs manual fix - user_id is NULL or invalid' as status
FROM documents d
WHERE d.user_id IS NULL 
   OR d.user_id = ''
   OR NOT EXISTS (
       SELECT 1 FROM users u
       WHERE (d.user_id ~ '^[0-9]+$' AND u.id::integer = d.user_id::integer)
          OR u.id::text = d.user_id
   )
ORDER BY d.id
LIMIT 50;

-- Step 5: Create a view that properly joins documents with users
-- This view handles the TEXT to INTEGER conversion automatically
CREATE OR REPLACE VIEW documents_with_user_info AS
SELECT 
    d.id as document_id,
    d.name as document_name,
    d."date-upload" as upload_date,
    d.type as file_type,
    d.category,
    d.summary,
    d.user_id as document_user_id,
    u.id as user_table_id,
    COALESCE(u.name, 'ללא שם') as user_name,
    COALESCE(u.email, 'ללא אימייל') as user_email,
    CASE 
        WHEN d.user_id IS NULL OR d.user_id = '' THEN 'No user_id'
        WHEN u.id IS NULL THEN 'Invalid user_id'
        ELSE 'Valid'
    END as linkage_status
FROM documents d
LEFT JOIN users u ON (
    -- Match by converting TEXT to INTEGER
    (d.user_id ~ '^[0-9]+$' AND u.id::integer = d.user_id::integer)
    OR
    -- Fallback: direct text match
    u.id::text = d.user_id
);

-- Grant access to the view
GRANT SELECT ON documents_with_user_info TO authenticated;

-- Step 6: Create a helper function to get user name from document user_id
-- This function handles the TEXT to INTEGER conversion
CREATE OR REPLACE FUNCTION get_user_name_from_document_id(document_user_id TEXT)
RETURNS TEXT AS $$
DECLARE
    user_name_result TEXT;
BEGIN
    -- Try to find user by matching user_id
    -- Handle both integer conversion and direct text match
    SELECT name INTO user_name_result
    FROM users
    WHERE 
        (document_user_id ~ '^[0-9]+$' AND id::integer = document_user_id::integer)
        OR
        id::text = document_user_id
    LIMIT 1;
    
    RETURN COALESCE(user_name_result, 'ללא שם');
END;
$$ LANGUAGE plpgsql STABLE;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION get_user_name_from_document_id(TEXT) TO authenticated;

-- Step 7: Show final status after fixes
SELECT 
    'AFTER FIX' as status,
    COUNT(*) as total_documents,
    COUNT(CASE WHEN d.user_id IS NULL OR d.user_id = '' THEN 1 END) as missing_user_id,
    COUNT(CASE WHEN d.user_id IS NOT NULL AND d.user_id != '' AND u.id IS NULL THEN 1 END) as invalid_user_id,
    COUNT(CASE WHEN d.user_id IS NOT NULL AND d.user_id != '' AND u.id IS NOT NULL THEN 1 END) as valid_user_id
FROM documents d
LEFT JOIN users u ON (
    d.user_id ~ '^[0-9]+$' AND u.id::integer = d.user_id::integer
    OR
    u.id::text = d.user_id
);

-- Step 8: Sample query to verify the fix works
-- This shows documents with their user names
SELECT 
    document_id,
    document_name,
    document_user_id,
    user_name,
    user_email,
    linkage_status
FROM documents_with_user_info
ORDER BY document_id
LIMIT 20;

-- ============================================
-- SUMMARY
-- ============================================
-- After running this script:
-- 1. Invalid user_ids (that don't match any user) are set to NULL
-- 2. A view 'documents_with_user_info' is created that properly joins documents with users
-- 3. A function 'get_user_name_from_document_id()' is created to get user names
-- 4. Verification queries show the status before and after
-- 
-- Next steps:
-- 1. Review the documents that still have NULL user_id - these need manual fixing
-- 2. Update your application code to use the view or function to display user names
-- 3. The view handles the TEXT to INTEGER conversion automatically
-- ============================================
