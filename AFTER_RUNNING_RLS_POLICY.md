# What to Do After Running the RLS Policy SQL

## Step 1: Verify the Policy Was Created ✅

Run these verification queries in Supabase SQL Editor:

```sql
-- Check if RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'documents';
-- Should show: rowsecurity = true

-- Check existing policies
SELECT policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'documents';
-- Should show: "Users can view documents from their clinics" with cmd = 'SELECT'
```

## Step 2: Understand What Changed 🔍

**Before the policy:**
- Users could see all documents (or their own documents, depending on previous policies)

**After the policy:**
- Users can **ONLY** see documents where:
  - The user belongs to a clinic (via `user_clinics` table)
  - AND that clinic is linked to the document (via `document_clinics` table)
  - In other words: `user_clinics.clinic_id = document_clinics.clinic_id`

**Important:** Users will **NOT** see their own uploaded documents unless:
1. They belong to a clinic that is linked to their document, OR
2. You uncomment the optional policy in the SQL file

## Step 3: Test the Policy 🧪

### Test 1: Check User-Clinic Relationships

First, verify your data setup:

```sql
-- Check which users belong to which clinics
SELECT 
  u.email,
  u.id as user_id,
  uc.clinic_id,
  c.name as clinic_name
FROM users u
JOIN user_clinics uc ON u.id = uc.user_id
JOIN clinic c ON uc.clinic_id = c.id;
```

### Test 2: Check Document-Clinic Relationships

```sql
-- Check which documents are linked to which clinics
SELECT 
  d.id as document_id,
  d.name as document_name,
  dc.clinic_id,
  c.name as clinic_name
FROM documents d
JOIN document_clinics dc ON d.id = dc.document_id
JOIN clinic c ON dc.clinic_id = c.id;
```

### Test 3: Test as an Authenticated User

**In your application:**
1. Log in as a user who belongs to at least one clinic
2. Navigate to the documents page
3. You should only see documents that are linked to clinics you belong to

**In Supabase SQL Editor (as authenticated user):**
```sql
-- This query will respect RLS policies
-- It will only return documents where the current user's clinics match document clinics
SELECT * FROM documents;
```

## Step 4: Handle Edge Cases ⚠️

### If Users Can't See Their Own Documents

If you want users to also see documents they uploaded themselves (even if not shared with a clinic), uncomment this section in the SQL file and run it:

```sql
CREATE POLICY "Users can view their own documents"
  ON documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = documents.user_id 
      AND users.email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
```

### If No Documents Are Visible

Check:
1. **User belongs to clinics?**
   ```sql
   SELECT * FROM user_clinics WHERE user_id = (SELECT id FROM users WHERE email = 'user@example.com');
   ```

2. **Documents are linked to clinics?**
   ```sql
   SELECT * FROM document_clinics;
   ```

3. **Matching clinic_id exists?**
   ```sql
   -- Find matching clinic_ids
   SELECT DISTINCT uc.clinic_id
   FROM user_clinics uc
   WHERE uc.user_id = (SELECT id FROM users WHERE email = 'user@example.com')
   INTERSECT
   SELECT DISTINCT dc.clinic_id
   FROM document_clinics dc;
   ```

## Step 5: Test in Your Application 🚀

### For Regular Users (HomePage)

1. Log in as a user
2. Make sure the user belongs to at least one clinic (check `user_clinics` table)
3. Make sure some documents are linked to that clinic (check `document_clinics` table)
4. Navigate to the documents view
5. You should only see documents linked to your clinics

### For Clinic Users (AdminHomePage)

1. Log in as a clinic user
2. The clinic should see documents where `document_clinics.clinic_id` matches their clinic
3. This should work as before, since clinics query via `document_clinics` table

## Step 6: Monitor for Issues 📊

### Common Issues and Solutions

**Issue: "No documents visible"**
- **Cause:** User doesn't belong to any clinic, or documents aren't linked to clinics
- **Solution:** Ensure `user_clinics` and `document_clinics` tables have proper data

**Issue: "Permission denied"**
- **Cause:** RLS policy is too restrictive or there's a syntax error
- **Solution:** Check policy syntax and verify user authentication

**Issue: "Users can't see their own documents"**
- **Cause:** Documents aren't linked to clinics the user belongs to
- **Solution:** Either link documents to clinics, or enable the optional "own documents" policy

## Step 7: Verify INSERT and DELETE Policies 🔒

The SQL script only creates a SELECT policy. Make sure you have policies for INSERT and DELETE:

```sql
-- Check all policies
SELECT policyname, cmd 
FROM pg_policies 
WHERE tablename = 'documents';

-- If INSERT/DELETE policies are missing, you may need to add them
-- (The script only handles SELECT to avoid breaking existing functionality)
```

## Summary Checklist ✅

- [ ] SQL script ran successfully (no errors)
- [ ] RLS is enabled on `documents` table
- [ ] Policy "Users can view documents from their clinics" exists
- [ ] Tested querying documents as authenticated user
- [ ] Verified user-clinic relationships exist
- [ ] Verified document-clinic relationships exist
- [ ] Tested in application - users see only relevant documents
- [ ] Decided whether to enable "own documents" policy
- [ ] Checked INSERT/DELETE policies are still working

## Need Help? 🆘

If something doesn't work:
1. Check Supabase logs for RLS policy errors
2. Verify all table relationships are correct
3. Test with a simple query first
4. Check that users are properly authenticated

