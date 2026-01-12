# Fix: Link Uploaded Documents to User ID

## Problem
1. Documents uploaded without `user_id` being set
2. Error: "Could not find a relationship between 'documents' and 'user_id' in the schema cache"
3. `user_id` column might be TEXT instead of INTEGER

## Solution

### Step 1: Fix Database Schema (REQUIRED)

Run this SQL in Supabase SQL Editor:

```sql
-- Copy and paste the contents of FIX_DOCUMENTS_USER_ID_COLUMN.sql
```

This will:
- Convert `user_id` from TEXT to INTEGER (if needed)
- Add foreign key constraint to `users(id)`
- Create index for better performance

### Step 2: Code Changes (Already Done ✅)

The following files have been updated:

1. **`src/pages/HomePage.tsx`**
   - Now includes `user_id: user.id` when inserting documents
   - Includes both old and new schema fields

2. **`src/pages/UploadPage.tsx`**
   - Already includes `user_id: user.id` (was already correct)

3. **`src/pages/AdminHomePage.tsx`**
   - Fixed the relationship query error
   - Now fetches documents separately to avoid schema cache issues

### Step 3: Test

1. **Run the SQL script** from Step 1
2. **Upload a new document** as a user
3. **Check the database** - `user_id` should now be populated
4. **Verify in clinic view** - documents should appear correctly

## What Changed

### Before:
- Documents inserted without `user_id`
- `user_id` column was NULL or TEXT type
- Relationship queries failed

### After:
- All documents linked to `user_id` when uploaded
- `user_id` is INTEGER with foreign key to `users(id)`
- Queries work correctly

## Verification

After running the SQL, verify:

```sql
-- Check user_id column type
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'documents' 
AND column_name = 'user_id';
-- Should show: data_type = 'integer'

-- Check foreign key exists
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'documents'
AND constraint_name = 'documents_user_id_fkey';
-- Should show the foreign key constraint

-- Check recent documents have user_id
SELECT id, name, user_id 
FROM documents 
ORDER BY id DESC 
LIMIT 10;
-- All new documents should have user_id populated
```

## Notes

- Existing documents with NULL `user_id` will remain NULL (they can't be automatically linked)
- New documents will always have `user_id` set
- The foreign key ensures data integrity

