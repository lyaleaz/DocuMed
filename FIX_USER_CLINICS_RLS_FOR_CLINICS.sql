-- ============================================
-- FIX USER_CLINICS RLS FOR CLINICS
-- Allows clinics to view user_clinics where they are the clinic
-- Run this in Supabase SQL Editor
-- ============================================

-- Drop existing clinic policy if it exists
DROP POLICY IF EXISTS "Clinics can view their patient memberships" ON user_clinics;

-- Create policy for clinics to view user_clinics where clinic_id matches
-- This allows clinics to see which users have joined them
CREATE POLICY "Clinics can view their patient memberships"
  ON user_clinics FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM clinic c
      WHERE c.id = user_clinics.clinic_id
      AND c.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );

-- ============================================
-- VERIFICATION:
-- ============================================
-- Check policies
SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'user_clinics';

-- ============================================
-- DONE!
-- Clinics can now view user_clinics entries where they are the clinic.
-- ============================================

