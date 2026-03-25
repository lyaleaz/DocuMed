-- ============================================
-- CREATE FUNCTION TO GET PATIENTS FOR A CLINIC
-- This function returns users who have joined a clinic
-- Handles the UUID (user_clinics.user_id) to INTEGER (users.id) mismatch
-- ============================================

-- Drop existing function if it exists (to ensure clean recreation)
DROP FUNCTION IF EXISTS public.get_clinic_patients(INTEGER);
DROP FUNCTION IF EXISTS get_clinic_patients(INTEGER);

-- Create a function that gets users who have joined a specific clinic
-- Explicitly create in public schema for Supabase
-- Using SQL language instead of plpgsql for better PostgREST compatibility
CREATE OR REPLACE FUNCTION public.get_clinic_patients(clinic_id_param INTEGER)
RETURNS TABLE (
  id INTEGER,
  name TEXT,
  email TEXT,
  phon TEXT
) 
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT DISTINCT
    u.id,
    u.name,
    u.email,
    u.phon
  FROM public.users u
  INNER JOIN auth.users au ON au.email = u.email
  INNER JOIN public.user_clinics uc ON uc.user_id = au.id
  WHERE uc.clinic_id = clinic_id_param
  ORDER BY u.name;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.get_clinic_patients(INTEGER) TO authenticated;

-- Also grant to anon role if needed (for public access, though you probably don't want this)
-- GRANT EXECUTE ON FUNCTION public.get_clinic_patients(INTEGER) TO anon;

-- ============================================
-- USAGE:
-- SELECT * FROM get_clinic_patients(9);  -- Replace 9 with your clinic_id
-- ============================================







