package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"time"

	"github.com/jackc/pgx/v5"
)

type databaseTelemetrySample struct {
	At               time.Time `json:"at"`
	LatencyMS        int64     `json:"latencyMs"`
	QueryCalls       *int64    `json:"queryCalls"`
	ReplicationLagMS *float64  `json:"replicationLagMs"`
}
type databaseTelemetry struct {
	Source           string                    `json:"source"`
	QueryCalls       *int64                    `json:"queryCalls"`
	ReplicationLagMS *float64                  `json:"replicationLagMs"`
	Samples          []databaseTelemetrySample `json:"samples"`
}

func databaseMetricSource(target databaseTarget) string {
	u, err := url.Parse(target.URI)
	if err != nil || u.User == nil {
		return ""
	}
	sum := sha256.Sum256([]byte(u.Host + "\x00" + u.User.Username() + "\x00" + target.Database))
	return hex.EncodeToString(sum[:])
}

// Read aggregate statistics only. Never return statement text or change provider settings.
func collectPostgresTelemetry(ctx context.Context, connection *pgx.Conn, stats *databaseTelemetry) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	var schema string
	if connection.QueryRow(ctx, "SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pg_stat_statements'", pgx.QueryExecModeSimpleProtocol).Scan(&schema) == nil {
		var calls *int64
		statement := "SELECT sum(calls)::bigint FROM " + pgx.Identifier{schema, "pg_stat_statements"}.Sanitize() + " WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database())"
		if connection.QueryRow(ctx, statement, pgx.QueryExecModeSimpleProtocol).Scan(&calls) == nil && calls != nil && *calls >= 0 {
			stats.QueryCalls = calls
		}
	}
	var lag *float64
	if connection.QueryRow(ctx, "SELECT max(extract(epoch FROM replay_lag)*1000)::double precision FROM pg_stat_replication", pgx.QueryExecModeSimpleProtocol).Scan(&lag) == nil && lag != nil && *lag >= 0 {
		stats.ReplicationLagMS = lag
	}
}

// Append atomically and keep at most 96 successful observations per registration.
const databaseTelemetryAppendSQL = `$7::jsonb || jsonb_build_object('samples',(SELECT coalesce(jsonb_agg(s.value ORDER BY s.ordinality),'[]'::jsonb) FROM jsonb_array_elements(coalesce(telemetry->'samples','[]'::jsonb)||($7::jsonb->'samples')) WITH ORDINALITY AS s(value,ordinality) WHERE s.ordinality>greatest(jsonb_array_length(coalesce(telemetry->'samples','[]'::jsonb))-95,0)))`
