
CREATE TABLE IF NOT EXISTS pollybase_account_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,category text NOT NULL,event text NOT NULL,source text NOT NULL DEFAULT 'Account',status text NOT NULL DEFAULT 'Success',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_account_events_owner_idx ON pollybase_account_events(user_id,created_at DESC);
CREATE OR REPLACE FUNCTION pollybase_capture_account_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid; category_name text; event_label text;
BEGIN
 IF TG_OP='DELETE' THEN owner_id:=OLD.user_id; ELSE owner_id:=NEW.user_id; END IF;
 IF NOT EXISTS(SELECT 1 FROM pollybase_users WHERE id=owner_id) THEN RETURN NULL; END IF;
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='pollybase_access_tokens' THEN IF OLD.revoked_at IS NOT DISTINCT FROM NEW.revoked_at THEN RETURN NULL; END IF;
  ELSIF (to_jsonb(OLD)-'updated_at') IS NOT DISTINCT FROM (to_jsonb(NEW)-'updated_at') THEN RETURN NULL; END IF;
 END IF;
 category_name:=CASE WHEN TG_TABLE_NAME='pollybase_clusters' THEN 'Clusters' WHEN TG_TABLE_NAME='pollybase_access_tokens' THEN 'Access tokens' ELSE 'Account' END;
 event_label:=CASE TG_TABLE_NAME WHEN 'pollybase_clusters' THEN 'Cluster' WHEN 'pollybase_access_tokens' THEN 'Access token' WHEN 'pollybase_profiles' THEN 'Profile' WHEN 'pollybase_account_preferences' THEN 'Preferences' WHEN 'pollybase_notification_settings' THEN 'Notification settings' ELSE 'Billing details' END;
 event_label:=event_label||CASE TG_OP WHEN 'INSERT' THEN ' created' WHEN 'DELETE' THEN ' deleted' ELSE CASE WHEN TG_TABLE_NAME='pollybase_access_tokens' THEN ' revoked' ELSE ' updated' END END;
 INSERT INTO pollybase_account_events(user_id,category,event) VALUES(owner_id,category_name,event_label);
 RETURN NULL;
END;$$;
DO $$ DECLARE target text; BEGIN FOREACH target IN ARRAY ARRAY['pollybase_clusters','pollybase_access_tokens','pollybase_profiles','pollybase_account_preferences','pollybase_notification_settings','pollybase_billing_profiles'] LOOP
 IF to_regclass(target) IS NOT NULL THEN EXECUTE format('DROP TRIGGER IF EXISTS account_activity_capture ON %I',target); EXECUTE format('CREATE TRIGGER account_activity_capture AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION pollybase_capture_account_event()',target); END IF;
END LOOP;END;$$;
