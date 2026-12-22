package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"
)

func (s *server) clusterKeys(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 4 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "keys" {
		return false
	}
	cid := parts[2]
	var owned bool
	if !uuidPattern.MatchString(cid) {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if e := s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_clusters WHERE id=$1 AND user_id=$2)", cid, user).Scan(&owned); e != nil {
		fail(w, 503, "Could not check cluster ownership.")
		return true
	}
	if !owned {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if len(parts) == 4 && r.Method == "GET" {
		rows, e := s.db.Query(r.Context(), "SELECT id,name,environment,prefix,scopes,created_at,expires_at,last_used_at FROM pollybase_cluster_api_keys WHERE cluster_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now()) ORDER BY created_at DESC", cid, user)
		if e != nil {
			fail(w, 503, "Could not load keys.")
			return true
		}
		defer rows.Close()
		result := []map[string]any{}
		for rows.Next() {
			var id, name, environment, prefix string
			var scopes []string
			var created, expires, last any
			if rows.Scan(&id, &name, &environment, &prefix, &scopes, &created, &expires, &last) != nil {
				fail(w, 503, "Could not read keys.")
				return true
			}
			result = append(result, map[string]any{"id": id, "name": name, "environment": environment, "prefix": prefix, "scopes": scopes, "createdAt": created, "expiresAt": expires, "lastUsedAt": last})
		}
		if rows.Err() != nil {
			fail(w, 503, "Could not read keys.")
			return true
		}
		respond(w, 200, map[string]any{"keys": result})
		return true
	}
	if !s.destructive(w, r, user) {
		return true
	}
	if len(parts) == 4 && r.Method == "POST" {
		var v struct {
			Name        string   `json:"name"`
			Environment string   `json:"environment"`
			Days        int      `json:"days"`
			Scopes      []string `json:"scopes"`
		}
		if !decode(w, r, &v) {
			return true
		}
		v.Name = strings.TrimSpace(v.Name)
		if len(v.Name) < 1 || len(v.Name) > 80 || !allowed(v.Environment, "development", "production") || !(v.Days == 0 || v.Days == 30 || v.Days == 90 || v.Days == 365) || len(v.Scopes) < 1 || len(v.Scopes) > 3 {
			fail(w, 400, "Choose a key name, environment, expiration and scopes.")
			return true
		}
		seen := map[string]bool{}
		for _, scope := range v.Scopes {
			if !allowed(scope, "gateway:read", "gateway:write", "cluster:orchestrate") || seen[scope] {
				fail(w, 400, "Invalid or duplicate scope.")
				return true
			}
			seen[scope] = true
		}
		random := make([]byte, 32)
		if _, e := rand.Read(random); e != nil {
			fail(w, 503, "Could not generate key.")
			return true
		}
		prefix := "pb_dev_"
		if v.Environment == "production" {
			prefix = "pb_prod_"
		}
		secret := prefix + hex.EncodeToString(random)
		digest := sha256.Sum256([]byte(secret))
		var keyID string
		e := s.db.QueryRow(r.Context(), "INSERT INTO pollybase_cluster_api_keys(cluster_id,user_id,name,environment,prefix,token_hash,scopes,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $8::int=0 THEN NULL ELSE now()+$8*interval '1 day' END) RETURNING id", cid, user, v.Name, v.Environment, secret[:len(prefix)+8], hex.EncodeToString(digest[:]), v.Scopes, v.Days).Scan(&keyID)
		if e != nil {
			fail(w, 503, "Could not save key.")
			return true
		}
		respond(w, 201, map[string]string{"id": keyID, "secret": secret})
		return true
	}
	if len(parts) == 5 && r.Method == "DELETE" && uuidPattern.MatchString(parts[4]) {
		tag, e := s.db.Exec(r.Context(), "UPDATE pollybase_cluster_api_keys SET revoked_at=now() WHERE id=$1 AND cluster_id=$2 AND user_id=$3 AND revoked_at IS NULL", parts[4], cid, user)
		if e != nil {
			fail(w, 503, "Could not revoke key.")
		} else if tag.RowsAffected() == 0 {
			fail(w, 404, "Key not found.")
		} else {
			respond(w, 200, map[string]bool{"revoked": true})
		}
		return true
	}
	fail(w, 405, "Unsupported API key action.")
	return true
}
func (s *server) authClusterKey(w http.ResponseWriter, r *http.Request, raw string) (string, bool) {
	prefix := "pb_dev_"
	if strings.HasPrefix(raw, "pb_prod_") {
		prefix = "pb_prod_"
	}
	if len(raw) != len(prefix)+64 {
		fail(w, 401, "Invalid API key.")
		return "", false
	}
	hash := sha256.Sum256([]byte(raw))
	var owner, cid string
	var scopes []string
	e := s.db.QueryRow(r.Context(), "SELECT k.user_id,k.cluster_id,k.scopes FROM pollybase_cluster_api_keys k JOIN pollybase_clusters c ON c.id=k.cluster_id AND c.user_id=k.user_id WHERE k.token_hash=$1 AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>now())", hex.EncodeToString(hash[:])).Scan(&owner, &cid, &scopes)
	if e != nil {
		fail(w, 401, "Invalid or expired API key.")
		return "", false
	}
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	scope := ""
	if len(parts) == 4 && parts[0] == "api" && parts[1] == "clusters" && parts[2] == cid {
		if (parts[3] == "settings" || parts[3] == "databases") && r.Method == "GET" {
			scope = "gateway:read"
		}
		if (parts[3] == "settings" && r.Method == "PATCH") || (parts[3] == "lifecycle" && r.Method == "POST") {
			scope = "cluster:orchestrate"
		}
	}
	if len(parts) >= 4 && parts[0] == "api" && parts[1] == "clusters" && parts[2] == cid && parts[3] == "sharding" {
		if len(parts) == 6 && parts[5] == "query" && r.Method == "POST" {
			scope = "gateway:read"
		} else if len(parts) >= 6 && parts[5] == "records" {
			if r.Method == "GET" {
				scope = "gateway:read"
			} else if r.Method == "PUT" || r.Method == "DELETE" {
				scope = "gateway:write"
			}
		} else {
			scope = "cluster:orchestrate"
		}
	}
	if len(parts) >= 4 && parts[0] == "api" && parts[1] == "clusters" && parts[2] == cid && parts[3] == "sql-sharding" {
		scope = "cluster:orchestrate"
	}
	if scope == "" || !allowed(scope, scopes...) {
		fail(w, 403, "Key does not grant access to this cluster endpoint.")
		return "", false
	}
	if !s.allowClusterConnection(w, r, cid) {
		return "", false
	}
	_, _ = s.db.Exec(r.Context(), "UPDATE pollybase_cluster_api_keys SET last_used_at=now() WHERE token_hash=$1", hex.EncodeToString(hash[:]))
	return owner, true
}
