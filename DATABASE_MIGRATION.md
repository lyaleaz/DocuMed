# Database Migration Guide

## Current Situation

Your `documents` table has a different schema than what the upload functionality expects:

**Current schema:**
- `id` (int8)
- `name` (text)
- `date-upload` (date)
- `type` (text)

**Required schema:**
- `id` (SERIAL PRIMARY KEY)
- `user_id` (INTEGER, references users)
- `clinic_id` (INTEGER, nullable, references clinic)
- `file_name` (TEXT)
- `file_path` (TEXT)
- `file_size` (BIGINT)
- `file_type` (TEXT)
- `uploaded_at` (TIMESTAMP)
- `created_at` (TIMESTAMP)

## Migration Options

### Option 1: Alter Existing Table (Recommended if table has data)

Run the migration `003_alter_documents_table.sql` which will:
- Add all required columns
- Preserve existing data by copying:
  - `name` → `file_name`
  - `type` → `file_type`
  - `date-upload` → `uploaded_at`
- Keep old columns (you can drop them later if needed)

```bash
supabase db push
```

Or run the SQL directly in Supabase SQL Editor.

### Option 2: Drop and Recreate (Only if table is empty)

If your `documents` table is empty and you don't need the old schema:

```sql
-- WARNING: This will delete all data in the documents table!
DROP TABLE IF EXISTS documents CASCADE;

-- Then run migration 001_create_documents_table.sql
```

### Option 3: Manual Column Addition

If you prefer to do it manually in Supabase Dashboard:

1. Go to Table Editor → `documents` table
2. Add the following columns:
   - `user_id` (int4, foreign key to users.id)
   - `clinic_id` (int4, nullable, foreign key to clinic.id)
   - `file_name` (text, not null)
   - `file_path` (text, not null)
   - `file_size` (int8, nullable)
   - `file_type` (text, nullable)
   - `uploaded_at` (timestamptz, default now())
   - `created_at` (timestamptz, default now())
3. Optionally remove old columns: `name`, `date-upload`, `type`

## After Migration

1. Make sure to run `002_create_storage_bucket.sql` to set up storage
2. Test the upload functionality
3. Verify that documents are being saved correctly

## Troubleshooting

If you get errors about missing columns:
- Check that all required columns exist
- Verify foreign key constraints are set up correctly
- Make sure RLS policies are in place
