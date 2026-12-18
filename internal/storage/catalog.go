// Package storage persists complete resource documents. The scope comes only
// from authenticated server context and is never decoded from a client item.
package storage

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
	_ "github.com/lib/pq"
	"github.com/lymboy/mochidock/internal/catalog"
	_ "github.com/mattn/go-sqlite3"
)

const scopedTable = "mochidock_account_resources"

var ErrConflict = errors.New("resource changed or unavailable")

type Store struct {
	db       *sql.DB
	postgres bool
	scoped   bool
	indexes  indexCache
}

func Open(ctx context.Context, driver, dsn string, scoped bool) (*Store, error) {
	column := "TEXT"
	switch driver {
	case "sqlite3":
		if dsn == "" {
			if err := os.MkdirAll("data", 0700); err != nil {
				return nil, err
			}
			dsn = "data/mochi.db?_busy_timeout=5000&_journal_mode=WAL"
		}
	case "mysql":
		column = "MEDIUMTEXT"
	case "postgres":
	default:
		return nil, errors.New("unknown DB_DRIVER")
	}
	if dsn == "" {
		return nil, errors.New("DB_DSN required")
	}
	db, err := sql.Open(driver, dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(4)
	store := &Store{db: db, postgres: driver == "postgres", scoped: scoped}
	// Preserve legacy personal collections. Never attach them to a first visitor.
	ddl := "CREATE TABLE IF NOT EXISTS resources (id VARCHAR(36) PRIMARY KEY, version INTEGER NOT NULL, body " + column + " NOT NULL, created BIGINT NOT NULL)"
	if scoped {
		ddl = "CREATE TABLE IF NOT EXISTS " + scopedTable + " (owner_id CHAR(64) NOT NULL,id VARCHAR(36) NOT NULL, version INTEGER NOT NULL,body " + column + " NOT NULL,created BIGINT NOT NULL, PRIMARY KEY(owner_id,id))"
	}
	// Existing tables can be used with CRUD-only credentials.
	if scoped {
		rows, probeErr := db.QueryContext(ctx, "SELECT owner_id,id,version,body,created FROM "+scopedTable+" WHERE 1=0")
		if probeErr == nil {
			rows.Close()
			return store, nil
		}
	}
	if _, err = db.ExecContext(ctx, ddl); err != nil {
		db.Close()
		return nil, err
	}
	return store, nil
}
func (s *Store) Close() error { return s.db.Close() }
func (s *Store) bind(q string) string {
	if s.postgres {
		for n := 1; strings.Contains(q, "?"); n++ {
			q = strings.Replace(q, "?", fmt.Sprintf("$%d", n), 1)
		}
	}
	return q
}

// A collection binds every query, including mutations, to one principal.
type Collection struct {
	store        *Store
	table, where string
	args         []any
}

func (s *Store) For(owner string) (Collection, error) {
	if s.scoped && len(owner) == 64 {
		return Collection{s, scopedTable, "owner_id=?", []any{owner}}, nil
	}
	if !s.scoped && owner == "" {
		return Collection{s, "resources", "1=1", nil}, nil
	}
	return Collection{}, errors.New("invalid collection scope")
}
func (c Collection) List(ctx context.Context) ([]json.RawMessage, error) {
	rows, err := c.store.db.QueryContext(ctx, c.store.bind("SELECT body FROM "+c.table+" WHERE "+c.where+" ORDER BY created DESC"), c.args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []json.RawMessage{}
	for rows.Next() {
		var b []byte
		if err = rows.Scan(&b); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
func (c Collection) Save(ctx context.Context, item catalog.Item) (catalog.Item, error) {
	item.Version++
	b, err := json.Marshal(item)
	if err != nil {
		return item, err
	}
	if item.Version == 1 {
		fields, values := "id,version,body,created", "?,?,?,?"
		if c.store.scoped {
			fields = "owner_id," + fields
			values = "?," + values
		}
		_, err = c.store.db.ExecContext(ctx, c.store.bind("INSERT INTO "+c.table+" ("+fields+") VALUES ("+values+")"), append(c.args, item.ID, 1, string(b), time.Now().UnixNano())...)
	} else {
		err = c.change(ctx, "UPDATE "+c.table+" SET body=?,version=?", item.ID, item.Version-1, string(b), item.Version)
	}
	return item, err
}
func (c Collection) Delete(ctx context.Context, id string, version int) error {
	return c.change(ctx, "DELETE FROM "+c.table, id, version)
}
func (c Collection) change(ctx context.Context, query, id string, version int, args ...any) error {
	args = append(args, c.args...)
	result, err := c.store.db.ExecContext(ctx, c.store.bind(query+" WHERE "+c.where+" AND id=? AND version=?"), append(args, id, version)...)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return ErrConflict
	}
	return nil
}

func (s *Store) Ping(ctx context.Context) error { return s.db.PingContext(ctx) }
