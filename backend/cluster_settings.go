package main

import (
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"net"
	"net/http"
	"net/netip"
	"strings"
)

func (s *server) clusterSettings(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 4 || parts[0] != "api" || parts[1] != "clusters" || !allowed(parts[3], "settings", "lifecycle", "cidr") {
		return false
	}
	cid := parts[2]
	if !uuidPattern.MatchString(cid) {
		fail(w, 404, "Cluster not found.")
		return true
	}
	var name, description, region, maintenance, status string
	var created any
	e := s.db.QueryRow(r.Context(), "SELECT name,description,region,maintenance,status,created_at FROM pollybase_clusters WHERE id=$1 AND user_id=$2", cid, user).Scan(&name, &description, &region, &maintenance, &status, &created)
	if e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			fail(w, 404, "Cluster not found.")
		} else {
			fail(w, 503, "Could not load cluster settings.")
		}
		return true
	}
	ctx := r.Context()
	if parts[3] == "settings" && len(parts) == 4 && r.Method == "GET" {
		if _, e = s.db.Exec(ctx, "INSERT INTO pollybase_cluster_security(cluster_id) VALUES($1) ON CONFLICT DO NOTHING", cid); e != nil {
			fail(w, 503, "Could not load security policy.")
			return true
		}
		rules := []map[string]any{}
		rows, e := s.db.Query(ctx, "SELECT id,network::text,description,created_at FROM pollybase_cluster_cidr_rules WHERE cluster_id=$1 ORDER BY created_at,id", cid)
		if e != nil {
			fail(w, 503, "Could not load CIDR rules.")
			return true
		}
		defer rows.Close()
		for rows.Next() {
			var id, network, desc string
			var at any
			if e = rows.Scan(&id, &network, &desc, &at); e != nil {
				fail(w, 503, "Could not read CIDR rules.")
				return true
			}
			rules = append(rules, map[string]any{"id": id, "cidr": network, "description": desc, "createdAt": at})
		}
		if rows.Err() != nil {
			fail(w, 503, "Could not read CIDR rules.")
			return true
		}
		respond(w, 200, map[string]any{"id": cid, "name": name, "description": description, "region": region, "maintenance": maintenance, "status": status, "createdAt": created, "security": map[string]bool{"requireTls": true, "verifyCertificates": true}, "rules": rules})
		return true
	}
	if parts[3] == "settings" && len(parts) == 4 && r.Method == "PATCH" {
		var v struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			Region      string `json:"region"`
			Maintenance string `json:"maintenance"`
		}
		if !decode(w, r, &v) {
			return true
		}
		v.Name = strings.TrimSpace(v.Name)
		if !names.MatchString(v.Name) || len(v.Description) > 1000 || !allowed(v.Region, "us-east-1", "eu-west-1", "ap-southeast-1") || !allowed(v.Maintenance, "sunday", "saturday", "wednesday") {
			fail(w, 400, "Invalid cluster settings.")
			return true
		}
		_, e = s.db.Exec(ctx, "UPDATE pollybase_clusters SET name=$3,description=$4,region=$5,maintenance=$6,updated_at=now() WHERE id=$1 AND user_id=$2", cid, user, v.Name, v.Description, v.Region, v.Maintenance)
		if e != nil {
			var pg *pgconn.PgError
			if errors.As(e, &pg) && pg.Code == "23505" {
				fail(w, 409, "A cluster with this name already exists.")
			} else {
				fail(w, 503, "Could not save settings.")
			}
			return true
		}
		respond(w, 200, map[string]bool{"saved": true})
		return true
	}
	if parts[3] == "lifecycle" && len(parts) == 4 && r.Method == "POST" {
		if !s.destructive(w, r, user) {
			return true
		}
		var v struct {
			Action string `json:"action"`
		}
		if !decode(w, r, &v) {
			return true
		}
		if !allowed(v.Action, "pause", "resume") {
			fail(w, 400, "Choose pause or resume.")
			return true
		}
		next := "configured"
		if v.Action == "pause" {
			next = "paused"
		}
		if _, e = s.db.Exec(ctx, "UPDATE pollybase_clusters SET status=$3,updated_at=now() WHERE id=$1 AND user_id=$2", cid, user, next); e != nil {
			fail(w, 503, "Could not update lifecycle.")
			return true
		}
		respond(w, 200, map[string]string{"status": next})
		return true
	}
	if parts[3] == "cidr" {
		if !s.destructive(w, r, user) {
			return true
		}
		if len(parts) == 4 && r.Method == "POST" {
			var v struct {
				CIDR        string `json:"cidr"`
				Description string `json:"description"`
			}
			if !decode(w, r, &v) {
				return true
			}
			prefix, e := netip.ParsePrefix(strings.TrimSpace(v.CIDR))
			if e != nil || len(v.Description) > 200 {
				fail(w, 400, "Enter a valid IPv4 or IPv6 CIDR block and a description up to 200 characters.")
				return true
			}
			_, e = s.db.Exec(ctx, "INSERT INTO pollybase_cluster_cidr_rules(cluster_id,network,description) VALUES($1,$2,$3)", cid, prefix.Masked().String(), v.Description)
			if e != nil {
				var pg *pgconn.PgError
				if errors.As(e, &pg) && pg.Code == "23505" {
					fail(w, 409, "This CIDR rule already exists.")
				} else {
					fail(w, 503, "Could not save CIDR rule.")
				}
				return true
			}
			respond(w, 201, map[string]bool{"saved": true})
			return true
		}
		if len(parts) == 5 && r.Method == "DELETE" && uuidPattern.MatchString(parts[4]) {
			tag, e := s.db.Exec(ctx, "DELETE FROM pollybase_cluster_cidr_rules WHERE id=$1 AND cluster_id=$2", parts[4], cid)
			if e != nil {
				fail(w, 503, "Could not remove CIDR rule.")
			} else if tag.RowsAffected() == 0 {
				fail(w, 404, "Rule not found.")
			} else {
				respond(w, 200, map[string]bool{"deleted": true})
			}
			return true
		}
	}
	fail(w, 405, "Unsupported cluster settings action.")
	return true
}

// Applied to CLI registration, the existing programmatic cluster connection entry point.
func (s *server) allowClusterConnection(w http.ResponseWriter, r *http.Request, cid string) bool {
	var state string
	if e := s.db.QueryRow(r.Context(), "SELECT status FROM pollybase_clusters WHERE id=$1", cid).Scan(&state); e != nil {
		fail(w, 503, "Could not check cluster state.")
		return false
	}
	if state == "paused" {
		fail(w, 409, "This cluster is paused.")
		return false
	}
	rows, e := s.db.Query(r.Context(), "SELECT network::text FROM pollybase_cluster_cidr_rules WHERE cluster_id=$1", cid)
	if e != nil {
		fail(w, 503, "Could not check network policy.")
		return false
	}
	defer rows.Close()
	host, _, e := net.SplitHostPort(r.RemoteAddr)
	ip, parseErr := netip.ParseAddr(host)
	if e != nil || parseErr != nil {
		ip = netip.Addr{}
	}
	if ip.IsValid() && ip.IsLoopback() && r.Header.Get("X-Pollybase-Proxy") == "1" {
		forwarded, e := netip.ParseAddr(strings.TrimSpace(r.Header.Get("X-Pollybase-Client-IP")))
		if e != nil {
			ip = netip.Addr{}
		} else {
			ip = forwarded
		}
	}
	count := 0
	matched := false
	for rows.Next() {
		var value string
		if rows.Scan(&value) != nil {
			fail(w, 503, "Could not check network policy.")
			return false
		}
		prefix, e := netip.ParsePrefix(value)
		if e != nil {
			fail(w, 503, "Invalid stored network policy.")
			return false
		}
		count++
		if ip.IsValid() && prefix.Contains(ip.Unmap()) {
			matched = true
		}
	}
	if rows.Err() != nil {
		fail(w, 503, "Could not check network policy.")
		return false
	}
	if count > 0 && !matched {
		fail(w, 403, "Connection source is outside the cluster IP allowlist.")
		return false
	}
	return true
}
