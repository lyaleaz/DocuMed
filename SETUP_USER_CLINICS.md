# User-Clinic Join Functionality Setup

This guide explains how to set up the many-to-many relationship between users and clinics.

## Overview

The system now supports:
- ✅ Users can join multiple clinics (many-to-many relationship)
- ✅ Join button is disabled after joining a clinic
- ✅ Database tracks all clinic memberships
- ✅ UI shows "Joined" status for clinics the user has already joined

## Database Setup

### Step 1: Create the Junction Table

Run the SQL migration file in your Supabase SQL Editor:

**File:** `supabase/migrations/004_create_user_clinics_table.sql`

Or run this SQL directly in Supabase:

```sql
-- Create junction table for many-to-many relationship between users and clinics
CREATE TABLE IF NOT EXISTS user_clinics (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, clinic_id) -- Prevent duplicate joins
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_user_clinics_user_id ON user_clinics(user_id);
CREATE INDEX IF NOT EXISTS idx_user_clinics_clinic_id ON user_clinics(clinic_id);

-- Enable RLS (Row Level Security)
ALTER TABLE user_clinics ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own clinic memberships
CREATE POLICY "Users can view their own clinic memberships"
  ON user_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = user_clinics.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- Policy: Users can insert their own clinic memberships
CREATE POLICY "Users can insert their own clinic memberships"
  ON user_clinics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = user_clinics.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- Policy: Users can delete their own clinic memberships
CREATE POLICY "Users can delete their own clinic memberships"
  ON user_clinics FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = user_clinics.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
```

### Step 2: Verify the Table

After running the migration, verify the table was created:

1. Go to Supabase Dashboard → Table Editor
2. You should see a new table called `user_clinics`
3. It should have columns: `id`, `user_id`, `clinic_id`, `joined_at`

## How It Works

### User Flow

1. User navigates to "Join a Clinic" page
2. System fetches all available clinics
3. System fetches clinics the user has already joined
4. For each clinic:
   - If already joined: Button shows "Joined" and is disabled
   - If not joined: Button shows "Join" and is clickable
5. When user clicks "Join":
   - Record is inserted into `user_clinics` table
   - Button immediately updates to "Joined" and becomes disabled
   - Success message is displayed

### Database Structure

```
users (1) ────< (many) user_clinics (many) >─── (1) clinic
```

- One user can join many clinics
- One clinic can have many users
- The `user_clinics` table is the junction table that links them

## Features

### ✅ Implemented Features

1. **Many-to-Many Relationship**: Users can join multiple clinics
2. **Join Functionality**: Clicking "Join" inserts a record into the database
3. **Button State Management**: 
   - Shows "Join" for unjoined clinics
   - Shows "Joined" for already-joined clinics
   - Button is disabled after joining
4. **Error Handling**: Shows error messages if join fails
5. **Success Feedback**: Shows success message after joining
6. **Duplicate Prevention**: Database UNIQUE constraint prevents duplicate joins

### UI States

- **Join Button (Active)**: Green gradient, clickable
- **Join Button (Joining)**: Shows "Joining..." while processing
- **Join Button (Joined)**: Gray, disabled, shows "Joined"

## Testing

1. Log in as a patient user
2. Navigate to "Join a Clinic" page
3. Try joining a clinic - button should change to "Joined"
4. Refresh the page - button should still show "Joined"
5. Try joining another clinic - should work
6. Try joining the same clinic again - should be prevented

## Troubleshooting

### Issue: "Error joining clinic"
- Check that the `user_clinics` table exists
- Verify RLS policies are set up correctly
- Check browser console for detailed error messages

### Issue: Button doesn't disable after joining
- Check that the database insert succeeded
- Verify the `joinedClinicIds` state is being updated
- Check browser console for errors

### Issue: "You have already joined this clinic" error
- This is expected behavior - the UNIQUE constraint prevents duplicates
- The button should be disabled, but if it's not, refresh the page

## Next Steps (Optional Enhancements)

- Add ability to leave/unjoin a clinic
- Show list of joined clinics on the home page
- Add clinic filtering/search improvements
- Add pagination for large clinic lists
