-- Create a view that excludes the password column
-- This view can be used in the Supabase table editor instead of the users table
CREATE OR REPLACE VIEW users_safe AS
SELECT 
  id,
  name,
  email,
  phon
FROM users;

-- Grant permissions to use the view
GRANT SELECT ON users_safe TO authenticated;
GRANT SELECT ON users_safe TO anon;

