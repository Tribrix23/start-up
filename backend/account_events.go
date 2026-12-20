package main

import (
	"encoding/json"
	"fmt"
	"net/http"
)

func (s *server) accountEvents(r *http.Request, user string) ([]map[string]any, error) {
	filter := r.URL.Query().Get("category")
	if filter != "" && !allowed(filter, "All events", "Authentication", "Access tokens", "Clusters", "Account") {
		return nil, fmt.Errorf("invalid filter")
	}
	rows, e := s.db.Query(r.Context(), `SELECT id,created_at,category,event,source,status,metadata FROM (
 SELECT id,created_at,'Authentication'::text category,'Sign-in'::text event,coalesce(metadata->>'browser','Browser') source,'Success'::text status,metadata FROM pollybase_login_events WHERE user_id=$1
 UNION ALL SELECT id,created_at,category,event,source,status,'{}'::jsonb metadata FROM pollybase_account_events WHERE user_id=$1
 ) activity WHERE $2 IN ('','All events') OR category=$2 ORDER BY created_at DESC,id DESC LIMIT 100`, user, filter)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	events := []map[string]any{}
	for rows.Next() {
		var id, category, event, source, status string
		var at any
		var metadata json.RawMessage
		if e := rows.Scan(&id, &at, &category, &event, &source, &status, &metadata); e != nil {
			return nil, e
		}
		events = append(events, map[string]any{"id": id, "createdAt": at, "category": category, "event": event, "source": source, "status": status, "metadata": metadata})
	}
	return events, rows.Err()
}
