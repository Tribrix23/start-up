package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"net/http"
)

type preferences struct {
	Theme         string          `json:"theme"`
	Tint          int             `json:"tint"`
	Contrast      int             `json:"contrast"`
	Brightness    int             `json:"brightness"`
	LayerContrast int             `json:"layerContrast"`
	Sidebar       string          `json:"sidebar"`
	Shortcuts     map[string]bool `json:"shortcuts"`
}

func (s *server) account(w http.ResponseWriter, r *http.Request, user string) {
	if r.URL.Path == "/api/account/activity" && r.Method == "GET" {
		events, e := s.accountEvents(r, user)
		if e != nil {
			fail(w, 400, "Could not load activity or invalid filter.")
		} else {
			respond(w, 200, map[string]any{"events": events})
		}
		return
	}
	if s.accountData(w, r, user) {
		return
	}
	ctx := r.Context()
	if r.URL.Path == "/api/account" && r.Method == "GET" {
		var first, last, email, username string
		var settings json.RawMessage = []byte(`{}`)
		if s.db.QueryRow(ctx, "SELECT p.first_name,p.last_name,u.email,p.username FROM pollybase_profiles p JOIN pollybase_users u ON u.id=p.user_id WHERE u.id=$1", user).Scan(&first, &last, &email, &username) != nil {
			fail(w, 503, "Could not load account.")
			return
		}
		_ = s.db.QueryRow(ctx, "SELECT settings FROM pollybase_account_preferences WHERE user_id=$1", user).Scan(&settings)
		sessions := []map[string]any{}
		rows, e := s.db.Query(ctx, "SELECT id,created_at,metadata,token_hash=$2 FROM pollybase_sessions WHERE user_id=$1 AND expires_at>now() ORDER BY created_at DESC", user, sessionHash(r))
		if e != nil {
			fail(w, 503, "Could not load sessions.")
			return
		}
		defer rows.Close()
		for rows.Next() {
			var created any
			var sessionID string
			var current bool
			var meta json.RawMessage
			if rows.Scan(&sessionID, &created, &meta, &current) != nil {
				fail(w, 503, "Could not load sessions.")
				return
			}
			sessions = append(sessions, map[string]any{"id": sessionID, "current": current, "createdAt": created, "metadata": meta})
		}

		events, e := s.accountEvents(r, user)
		if e != nil {
			fail(w, 503, "Could not load account activity.")
			return
		}
		respond(w, 200, map[string]any{"profile": map[string]string{"firstName": first, "lastName": last, "email": email, "username": username}, "settings": settings, "sessions": sessions, "events": events})
		return
	}
	if r.URL.Path == "/api/account/profile" && r.Method == "PATCH" {
		var v struct {
			First    string `json:"firstName"`
			Last     string `json:"lastName"`
			Username string `json:"username"`
		}
		if !decode(w, r, &v) {
			return
		}
		if len(v.First) < 1 || len(v.First) > 100 || len(v.Last) < 1 || len(v.Last) > 100 || len(v.Username) > 100 {
			fail(w, 400, "Invalid profile fields.")
			return
		}
		if _, e := s.db.Exec(ctx, "UPDATE pollybase_profiles SET first_name=$2,last_name=$3,username=$4,updated_at=now() WHERE user_id=$1", user, v.First, v.Last, v.Username); e != nil {
			fail(w, 503, "Could not save profile.")
			return
		}
		respond(w, 200, map[string]bool{"saved": true})
		return
	}
	if r.URL.Path == "/api/account/preferences" && r.Method == "PUT" {
		var v preferences
		if !decode(w, r, &v) {
			return
		}
		if !allowed(v.Theme, "light", "dark", "system") || !allowed(v.Sidebar, "Open", "Closed", "Expand on hover") || v.Tint < 0 || v.Tint > 100 || v.Contrast < 0 || v.Contrast > 100 || v.Brightness < 0 || v.Brightness > 100 || v.LayerContrast < 0 || v.LayerContrast > 100 || len(v.Shortcuts) > 32 {
			fail(w, 400, "Invalid preferences.")
			return
		}
		data, _ := json.Marshal(v)
		if _, e := s.db.Exec(ctx, "INSERT INTO pollybase_account_preferences(user_id,settings) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET settings=$2,updated_at=now()", user, data); e != nil {
			fail(w, 503, "Could not save preferences.")
			return
		}
		respond(w, 200, map[string]bool{"saved": true})
		return
	}
	if r.URL.Path == "/api/account/sessions/signout" && r.Method == "POST" {
		var body struct {
			ID  string `json:"id"`
			All bool   `json:"all"`
		}
		if !decode(w, r, &body) {
			return
		}
		self := false
		if !body.All && uuidPattern.MatchString(body.ID) {
			if e := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_sessions WHERE user_id=$1 AND id=$2 AND token_hash=$3)", user, body.ID, sessionHash(r)).Scan(&self); e != nil {
				fail(w, 503, "Could not load session.")
				return
			}
		}
		if !self && !s.destructive(w, r, user) {
			return
		}
		current := false
		if body.All {
			tx, e := s.db.Begin(ctx)
			if e != nil {
				fail(w, 503, "Could not sign out devices.")
				return
			}
			defer tx.Rollback(ctx)
			if _, e = tx.Exec(ctx, "DELETE FROM pollybase_sessions WHERE user_id=$1", user); e != nil {
				fail(w, 503, "Could not sign out devices.")
				return
			}
			if _, e = tx.Exec(ctx, "DELETE FROM pollybase_security_challenges WHERE user_id=$1", user); e != nil {
				fail(w, 503, "Could not clear sign-in challenges.")
				return
			}
			if _, e = tx.Exec(ctx, "DELETE FROM pollybase_mfa_email_codes WHERE user_id=$1", user); e != nil {
				fail(w, 503, "Could not clear email challenges.")
				return
			}
			if tx.Commit(ctx) != nil {
				fail(w, 503, "Could not sign out devices.")
				return
			}
			current = true
		} else {
			if !uuidPattern.MatchString(body.ID) {
				fail(w, 404, "Session not found.")
				return
			}
			e := s.db.QueryRow(ctx, "DELETE FROM pollybase_sessions WHERE user_id=$1 AND id=$2 RETURNING token_hash=$3", user, body.ID, sessionHash(r)).Scan(&current)
			if errors.Is(e, pgx.ErrNoRows) {
				fail(w, 404, "Session not found.")
				return
			}
			if e != nil {
				fail(w, 503, "Could not sign out device.")
				return
			}
		}
		respond(w, 200, map[string]bool{"signedOut": true, "signedOutCurrent": current})
		return
	}
	if r.URL.Path == "/api/account/sessions/revoke" && r.Method == "POST" {
		if !s.destructive(w, r, user) {
			return
		}
		token := ""
		for _, name := range []string{"__Host-pollybase_session", "pollybase_session"} {
			if c, e := r.Cookie(name); e == nil {
				token = c.Value
				break
			}
		}
		sum := sha256.Sum256([]byte(token))
		if _, e := s.db.Exec(ctx, "DELETE FROM pollybase_sessions WHERE user_id=$1 AND token_hash<>$2", user, hex.EncodeToString(sum[:])); e != nil {
			fail(w, 503, "Could not revoke sessions.")
			return
		}
		respond(w, 200, map[string]bool{"revoked": true})
		return
	}
	fail(w, 404, "Not found.")
}

func (s *server) destructive(w http.ResponseWriter, r *http.Request, user string) bool {
	var required bool
	e := s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND require_destructive)", user).Scan(&required)
	if e != nil {
		fail(w, 503, "Security policy unavailable.")
		return false
	}
	if !required {
		return true
	}
	token := ""
	for _, name := range []string{"__Host-pollybase_session", "pollybase_session"} {
		if c, e := r.Cookie(name); e == nil {
			token = c.Value
			break
		}
	}
	sum := sha256.Sum256([]byte(token))
	var fresh bool
	e = s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_sessions WHERE user_id=$1 AND token_hash=$2 AND mfa_verified_at>now()-interval '5 minutes')", user, hex.EncodeToString(sum[:])).Scan(&fresh)
	if e != nil || !fresh {
		fail(w, 403, "Verify MFA in Account Security before performing this action.")
		return false
	}
	return true
}

func sessionHash(r *http.Request) string {
	token := ""
	for _, name := range []string{"__Host-pollybase_session", "pollybase_session"} {
		if c, e := r.Cookie(name); e == nil {
			token = c.Value
			break
		}
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
