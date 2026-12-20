-- Names can be shared by multiple users; these indexes are intentionally non-unique.
CREATE INDEX IF NOT EXISTS pollybase_profiles_first_name_idx
  ON public.pollybase_profiles (first_name);
CREATE INDEX IF NOT EXISTS pollybase_profiles_last_name_idx
  ON public.pollybase_profiles (last_name);

-- pollybase_users.email is already covered by the UNIQUE constraint's B-tree
-- index, pollybase_users_email_key. Emails are normalized to lowercase.
