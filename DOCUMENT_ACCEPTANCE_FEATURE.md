# Document Acceptance Feature

This document describes the implementation of the document acceptance feature, which allows clinics to accept shared documents and tracks this status in the database.

## Overview

When a user shares a document with a clinic:
1. The clinic selection is saved to the `document_clinics` table (already implemented)
2. The clinic can accept the document, which saves the acceptance timestamp
3. Users can see which clinics have accepted their shared documents

## Database Changes

### Migration: `006_add_accepted_at_to_document_clinics.sql`

- Added `accepted_at` column to `document_clinics` table (TIMESTAMP WITH TIME ZONE, nullable)
- Created index on `accepted_at` for faster queries
- Added RLS policy to allow clinics to update `accepted_at` for documents shared with them

## Frontend Changes

### AdminHomePage (Clinic View)

**New Features:**
- Added "Accept" button for each shared document
- Shows "✓ אושר" (Accepted) badge when document is accepted
- Displays acceptance date in tooltip
- Updates local state immediately when accepting

**Implementation:**
- `handleAcceptDocument()` function updates `accepted_at` in database
- Fetches `accepted_at` status when loading shared documents
- Shows loading state while accepting

### HomePage (User View)

**New Features:**
- Shows green checkmark (✓) indicator next to clinic names that have accepted the document
- Fetches and displays acceptance status for all shared documents
- Updates acceptance status when viewing documents

**Implementation:**
- Added `documentClinicAccepted` state to track acceptance status per document/clinic
- Fetches `accepted_at` when loading document shares
- Displays visual indicator for accepted documents

## How to Use

### For Clinics (AdminHomePage)

1. Log in as a clinic user
2. View shared documents in the "מסמכים משותפים" (Shared Documents) section
3. Click the "✓ אשר" (Accept) button next to a document
4. The button changes to "✓ אושר" (Accepted) badge showing the document was accepted

### For Users (HomePage)

1. Log in as a regular user
2. View your documents in "המסמכים שלי" (My Documents)
3. For documents shared with clinics, you'll see:
   - Clinic names with a green checkmark (✓) if accepted
   - Clinic names without checkmark if not yet accepted

## Database Schema

```sql
document_clinics (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  clinic_id INTEGER NOT NULL REFERENCES clinic(id),
  shared_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  accepted_at TIMESTAMP WITH TIME ZONE,  -- NEW: tracks when clinic accepted
  UNIQUE(document_id, clinic_id)
)
```

## RLS Policies

1. **Users can view their own document shares** - Users can see which clinics they shared with and acceptance status
2. **Clinics can view documents shared with them** - Clinics can see documents shared with them
3. **Clinics can update accepted_at** - Clinics can accept documents shared with them (NEW)

## Testing

1. **Test Clinic Acceptance:**
   - Share a document with a clinic
   - Log in as the clinic
   - Accept the document
   - Verify `accepted_at` is set in database

2. **Test User View:**
   - As a user, share a document with a clinic
   - Log in as the clinic and accept it
   - Log back in as the user
   - Verify the checkmark appears next to the clinic name

## Files Modified

- `supabase/migrations/006_add_accepted_at_to_document_clinics.sql` (NEW)
- `src/pages/AdminHomePage.tsx` - Added accept functionality
- `src/pages/AdminHomePage.css` - Added styles for accept button and badge
- `src/pages/HomePage.tsx` - Added acceptance status display
- `src/pages/HomePage.css` - Added styles for acceptance indicator

## Next Steps

To apply these changes:

1. Run the migration SQL in Supabase SQL Editor:
   ```sql
   -- Run: supabase/migrations/006_add_accepted_at_to_document_clinics.sql
   ```

2. The frontend changes are already in place and will work once the database migration is applied.

