package main

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"sync"
	"time"
)

type shardConnection interface {
	BeginTx(context.Context, pgx.TxOptions) (pgx.Tx, error)
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
	QueryRow(context.Context, string, ...any) pgx.Row
	Query(context.Context, string, ...any) (pgx.Rows, error)
	Close(context.Context) error
}
type shardPooledConnection struct{ *pgxpool.Conn }

func (c *shardPooledConnection) Close(context.Context) error { c.Release(); return nil }

type shardPoolEntry struct {
	pool *pgxpool.Pool
	used time.Time
}

var shardPools = struct {
	sync.Mutex
	entries map[string]shardPoolEntry
}{entries: map[string]shardPoolEntry{}}

// Cached pools use the same verified TLS and guarded DNS/dialer configuration as
// initial enrollment. Credential ciphertext and tenant identity scope each key.
// Bound both total pools and connections per pool to protect provider quotas.
func acquireShardConnection(ctx context.Context, key string, config *pgx.ConnConfig) (shardConnection, error) {
	shardPools.Lock()
	entry, ok := shardPools.entries[key]
	if !ok {
		if len(shardPools.entries) >= 64 {
			oldest := ""
			var at time.Time
			for candidate, value := range shardPools.entries {
				if value.pool.Stat().AcquiredConns() == 0 && (oldest == "" || value.used.Before(at)) {
					oldest, at = candidate, value.used
				}
			}
			if oldest == "" {
				shardPools.Unlock()
				return nil, errors.New("shard connection capacity reached")
			}
			evicted := shardPools.entries[oldest]
			delete(shardPools.entries, oldest)
			go evicted.pool.Close()
		}
		cfg, err := pgxpool.ParseConfig("")
		if err != nil {
			shardPools.Unlock()
			return nil, err
		}
		cfg.ConnConfig = config.Copy()
		cfg.MaxConns = 2
		cfg.MinConns = 0
		cfg.MaxConnIdleTime = 2 * time.Minute
		cfg.MaxConnLifetime = 5 * time.Minute
		pool, err := pgxpool.NewWithConfig(ctx, cfg)
		if err != nil {
			shardPools.Unlock()
			return nil, err
		}
		entry = shardPoolEntry{pool: pool}
	}
	entry.used = time.Now()
	shardPools.entries[key] = entry
	shardPools.Unlock()
	conn, err := entry.pool.Acquire(ctx)
	if err != nil {
		return nil, errors.New("shard connection unavailable")
	}
	return &shardPooledConnection{conn}, nil
}
func closeShardPools() {
	shardPools.Lock()
	entries := shardPools.entries
	shardPools.entries = map[string]shardPoolEntry{}
	shardPools.Unlock()
	for _, entry := range entries {
		entry.pool.Close()
	}
}
