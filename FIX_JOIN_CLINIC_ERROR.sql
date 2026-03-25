-- ============================================
-- FIX: Create user_clinics Table
-- Copy and paste ALL of this into Supabase SQL Editor
-- ============================================

-- Create the junction table for users and clinics
CREATE TABLE IF NOT EXISTS user_clinics (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, clinic_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_clinics_user_id ON user_clinics(user_id);
CREATE INDEX IF NOT EXISTS idx_user_clinics_clinic_id ON user_clinics(clinic_id);

-- Enable RLS
ALTER TABLE user_clinics ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own clinic memberships" ON user_clinics;
DROP POLICY IF EXISTS "Users can insert their own clinic memberships" ON user_clinics;
DROP POLICY IF EXISTS "Users can delete their own clinic memberships" ON user_clinics;

-- Create RLS policies
CREATE POLICY "Users can view their own clinic memberships"
  ON user_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = user_clinics.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

CREATE POLICY "Users can insert their own clinic memberships"
  ON user_clinics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = user_clinics.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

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
-- DONE! The table is now created.
-- Refresh your app and try joining a clinic again.
-- ============================================
