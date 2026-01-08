# Storage Bucket Setup Instructions

## For Local Development

The storage bucket is automatically configured in `supabase/config.toml`. 
If you're running Supabase locally, restart your Supabase instance:

```bash
supabase stop
supabase start
```

## For Production / Remote Supabase

You have two options:

### Option 1: Using Supabase Dashboard (Recommended)

1. Go to your Supabase project dashboard
2. Navigate to **Storage** in the left sidebar
3. Click **New bucket**
4. Set the following:
   - **Name**: `documents`
   - **Public bucket**: Unchecked (Private)
   - **File size limit**: 50 MB
   - **Allowed MIME types**: Leave empty (allows all types)
5. Click **Create bucket**

### Option 2: Using SQL Migration

Run the migration file:
```bash
supabase db push
```

Or manually run the SQL in `supabase/migrations/002_create_storage_bucket.sql` in your Supabase SQL editor.

## Storage Policies

The migration also sets up Row Level Security (RLS) policies that:
- Allow users to upload files only to their own folder (folder name = user ID)
- Allow users to read only their own documents
- Allow users to delete only their own documents

These policies ensure that users can only access their own documents.

## Troubleshooting

If you see the error "תיקיית המסמכים לא קיימת" (Documents folder does not exist):
1. Make sure you've created the `documents` bucket (see options above)
2. For local development, restart Supabase: `supabase restart`
3. Check that the bucket name is exactly `documents` (case-sensitive)
