# Quick Start: After Running the RLS Policy SQL

## ✅ Step 1: Verify the Policy Was Created (30 seconds)

Run these queries in Supabase SQL Editor to confirm everything worked:

```sql
-- 1. Check if RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'documents';
-- ✅ Should show: rowsecurity = true

-- 2. Check the policies exist
SELECT policyname, cmd 
FROM pg_policies 
WHERE tablename = 'documents';
-- ✅ Should show TWO policies:
--    - "Users can view documents from their clinics"
--    - "Clinics can view documents from joined users"
```

**If you see both policies listed, you're good to go! ✅**

---

## 🧪 Step 2: Test in Your Application (2 minutes)

### Test as a Regular User:

1. **Log in** to your app as a regular user
2. **Make sure** the user belongs to at least one clinic:
   - Check `user_clinics` table: `SELECT * FROM user_clinics WHERE user_id = 'YOUR_USER_UUID';`
3. **Make sure** some documents are linked to that clinic:
   - Check `document_clinics` table: `SELECT * FROM document_clinics WHERE clinic_id = YOUR_CLINIC_ID;`
4. **Navigate** to the documents page in your app
5. **You should see** only documents linked to clinics you belong to

### Test as a Clinic User:

1. **Log in** as a clinic (e.g., "zohar clinic")
2. **Make sure** some users have joined your clinic:
   - Check `user_clinics` table: `SELECT * FROM user_clinics WHERE clinic_id = YOUR_CLINIC_ID;`
3. **Make sure** those users have documents linked to your clinic:
   - Check `document_clinics` table: `SELECT * FROM document_clinics WHERE clinic_id = YOUR_CLINIC_ID;`
4. **Navigate** to the clinic admin page
5. **You should see** only documents from users who have JOINED your clinic

---

## 🔍 Step 3: Verify Data Relationships (if nothing shows)

If you don't see any documents, check these relationships:

```sql
-- Check user-clinic relationships
SELECT 
  u.email as user_email,
  uc.clinic_id,
  c."clinic-name" as clinic_name
FROM users u
JOIN user_clinics uc ON u.id = uc.user_id
JOIN clinic c ON uc.clinic_id = c.id;

-- Check document-clinic relationships  
SELECT 
  d.id as document_id,
  d.name as document_name,
  dc.clinic_id,
  c."clinic-name" as clinic_name
FROM documents d
JOIN document_clinics dc ON d.id = dc.document_id
JOIN clinic c ON dc.clinic_id = c.id;

-- Find matching relationships (what users should see)
SELECT DISTINCT
  u.email as user_email,
  d.id as document_id,
  d.name as document_name,
  uc.clinic_id,
  c."clinic-name" as clinic_name
FROM users u
JOIN user_clinics uc ON u.id = uc.user_id
JOIN document_clinics dc ON uc.clinic_id = dc.clinic_id
JOIN documents d ON dc.document_id = d.id
JOIN clinic c ON uc.clinic_id = c.id;
```

---

## ⚠️ Common Issues & Quick Fixes

### Issue: "No documents visible"

**Possible causes:**
1. User doesn't belong to any clinic → Add user to `user_clinics` table
2. Documents aren't linked to clinics → Add documents to `document_clinics` table
3. No matching clinic_id → Make sure `user_clinics.clinic_id` matches `document_clinics.clinic_id`

**Quick fix:**
```sql
-- Add a user to a clinic (replace with your values)
INSERT INTO user_clinics (user_id, clinic_id)
SELECT 
  (SELECT id FROM auth.users WHERE email = 'user@example.com')::uuid,
  6;  -- clinic_id

-- Link a document to a clinic (replace with your values)
INSERT INTO document_clinics (document_id, clinic_id)
VALUES (26, 6);  -- document_id, clinic_id
```

### Issue: "Users can't see their own documents"

**Solution:** If you want users to also see documents they uploaded (even if not shared with a clinic), uncomment the optional policy in the SQL file (lines 70-81) and run it.

---

## 📋 Checklist

After running the SQL, make sure:

- [ ] SQL ran without errors
- [ ] RLS is enabled on `documents` table (rowsecurity = true)
- [ ] Two policies exist in `pg_policies`
- [ ] Tested as regular user - see only clinic-linked documents
- [ ] Tested as clinic user - see only documents from joined users
- [ ] Data relationships are correct (`user_clinics` and `document_clinics`)

---

## 🎯 What Changed?

**Before:**
- Users could see all documents (or their own)

**After:**
- ✅ Regular users: Only see documents linked to clinics they belong to
- ✅ Clinics: Only see documents from users who have JOINED that clinic

---

## 🆘 Still Having Issues?

1. Check Supabase logs for RLS policy errors
2. Verify all table relationships are correct
3. Test with a simple query first: `SELECT * FROM documents;` (while authenticated)
4. Make sure users are properly authenticated

---

**That's it! Your RLS policy is now active and securing document visibility.** 🎉

