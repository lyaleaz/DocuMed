-- ============================================
-- CREATE USER_CLINICS TABLE
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Create the junction table
CREATE TABLE IF NOT EXISTS user_clinics (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, clinic_id) -- Prevent duplicate joins
);

-- Step 2: Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_user_clinics_user_id ON user_clinics(user_id);
CREATE INDEX IF NOT EXISTS idx_user_clinics_clinic_id ON user_clinics(clinic_id);

-- Step 3: Enable RLS (Row Level Security)
ALTER TABLE user_clinics ENABLE ROW LEVEL SECURITY;

-- Step 4: Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Users can view their own clinic memberships" ON user_clinics;
DROP POLICY IF EXISTS "Users can insert their own clinic memberships" ON user_clinics;
DROP POLICY IF EXISTS "Users can delete their own clinic memberships" ON user_clinics;

-- Step 5: Create RLS policies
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

-- ============================================
-- VERIFICATION
-- Run this to verify the table was created:
-- SELECT * FROM user_clinics LIMIT 1;
-- ============================================







