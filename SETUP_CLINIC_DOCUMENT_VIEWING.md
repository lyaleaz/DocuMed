# Setup Clinic Document Viewing

This guide explains how to set up the system so clinics can view documents shared with them by users.

## Overview

The system now supports:
- ✅ Users can share documents with multiple clinics
- ✅ Clinics can view all documents shared with them
- ✅ Documents are saved in `document_clinics` table when users select clinics
- ✅ Clinics see patient information with each shared document

## Database Setup

### Step 1: Create document_clinics Table (if not already created)

Run the SQL from `CREATE_DOCUMENT_CLINICS_TABLE.sql` in Supabase SQL Editor.

### Step 2: Update RLS Policies for Clinic Viewing

Run the SQL from `UPDATE_DOCUMENT_CLINICS_FOR_CLINIC_VIEW.sql` in Supabase SQL Editor.

This adds policies that allow:
- Clinics to view `document_clinics` records where they are the clinic
- Clinics to view `documents` that are shared with them

### Step 3: Update Storage Policies for Clinic Access

Run the SQL from `UPDATE_STORAGE_POLICIES_FOR_CLINICS.sql` in Supabase SQL Editor.

This allows clinics to download/read document files from storage that are shared with them.

## How It Works

### User Flow (Sharing Documents)

1. User uploads a document
2. User selects clinics to share with (checkboxes)
3. Document is saved to `documents` table
4. Selected clinics are saved to `document_clinics` table
5. Each clinic-document relationship is stored with `shared_at` timestamp

### Clinic Flow (Viewing Shared Documents)

1. Clinic logs in to AdminHomePage
2. System fetches all documents from `document_clinics` where `clinic_id` matches
3. For each document, system fetches:
   - Document details (name, type, date, file path)
   - Patient information (user who shared it)
4. Clinic sees a list of all shared documents with:
   - Document name
   - Patient name and email
   - Document type and date
   - Download button

## Database Structure

```
documents (1) ────< (many) document_clinics (many) >─── (1) clinic
                      |
                      └── shared_at (timestamp)
```

- One document can be shared with many clinics
- One clinic can receive many documents
- The `document_clinics` table tracks all shares

## Features

### ✅ Implemented Features

1. **Document Sharing**: Users can select multiple clinics when uploading
2. **Clinic Viewing**: Clinics can see all documents shared with them
3. **Patient Information**: Each document shows which patient shared it
4. **Download Access**: Clinics can download shared documents
5. **Real-time Updates**: When user shares a document, clinic sees it immediately

### UI Components

- **HomePage (Users)**: Checkbox list to select clinics for sharing
- **AdminHomePage (Clinics)**: List of all shared documents with patient info

## Testing

1. **As a User:**
   - Upload a document
   - Select clinics to share with
   - Verify document is saved

2. **As a Clinic:**
   - Log in as clinic user
   - Navigate to AdminHomePage
   - Verify you can see documents shared with your clinic
   - Test downloading a document

## Troubleshooting

### Issue: Clinic can't see shared documents
- Check that `document_clinics` table exists
- Verify RLS policies are set up correctly
- Check that clinic email matches in `clinic` table

### Issue: Clinic can't download documents
- Check that storage policies are set up
- Verify file paths are correct in `documents` table
- Check browser console for errors

### Issue: Documents not saving when sharing
- Check that `document_clinics` table exists
- Verify RLS policies allow inserts
- Check browser console for errors

## Next Steps (Optional Enhancements)

- Add filtering by patient name
- Add search functionality for documents
- Add document preview
- Add notification when new document is shared
- Add ability to unshare documents
