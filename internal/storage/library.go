package storage

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/lymboy/mochidock/internal/catalog"
)

type reader interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

type Library struct {
	Version int64
	Spaces  []catalog.Space
}
type Snapshot struct {
	Library
	Items []json.RawMessage
}

var ErrInvalid = errors.New("invalid library")

func (s *Store) ensureLibrary(ctx context.Context, column string) error {
	rows, err := s.db.QueryContext(ctx, "SELECT owner_id,version,body FROM mochidock_libraries WHERE 1=0")
	if err == nil {
		return rows.Close()
	}
	_, err = s.db.ExecContext(ctx, "CREATE TABLE IF NOT EXISTS mochidock_libraries (owner_id VARCHAR(64) PRIMARY KEY, version BIGINT NOT NULL, body "+column+" NOT NULL)")
	return err
}
func (c Collection) owner() string {
	if c.store.scoped {
		return c.args[0].(string)
	}
	return "personal"
}
func (c Collection) library(ctx context.Context, db reader) (Library, error) {
	var l Library
	var raw []byte
	err := db.QueryRowContext(ctx, c.store.bind("SELECT version,body FROM mochidock_libraries WHERE owner_id=?"), c.owner()).Scan(&l.Version, &raw)
	if errors.Is(err, sql.ErrNoRows) {
		l.Spaces = []catalog.Space{{ID: catalog.DefaultSpace, Name: "默认空间", Folders: [][]string{}}}
		return l, nil
	}
	if err == nil {
		err = json.Unmarshal(raw, &l.Spaces)
	}
	return l, err
}
func (c Collection) Snapshot(ctx context.Context) (Snapshot, error) {
	tx, err := c.store.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return Snapshot{}, err
	}
	defer tx.Rollback()
	l, err := c.library(ctx, tx)
	if err != nil {
		return Snapshot{}, err
	}
	items, err := c.list(ctx, tx)
	if err != nil {
		return Snapshot{}, err
	}
	return Snapshot{l, items}, tx.Commit()
}
func (c Collection) Apply(ctx context.Context, l Library, items []catalog.Item) error {
	if l.Version < 0 || !catalog.ValidSpaces(l.Spaces) {
		return ErrInvalid
	}
	return c.write(ctx, &l, items, nil)
}

// The collection revision guards the entire import preview, including concurrent
// single-item edits. Omitted resources survive, and workspace IDs cannot vanish.
func (c Collection) write(ctx context.Context, next *Library, items []catalog.Item, extra func(*sql.Tx) error) error {
	tx, err := c.store.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	current, err := c.library(ctx, tx)
	if err != nil {
		return err
	}
	spaces := current.Spaces
	if next != nil {
		if current.Version != next.Version {
			return ErrConflict
		}
		spaces = next.Spaces
	}
	known := map[string]bool{}
	for _, s := range spaces {
		known[s.ID] = true
	}
	for _, s := range current.Spaces {
		if !known[s.ID] {
			return ErrInvalid
		}
	}
	data, err := json.Marshal(spaces)
	if err != nil || len(data) > 8<<20 {
		return ErrInvalid
	}
	if current.Version == 0 {
		_, err = tx.ExecContext(ctx, c.store.bind("INSERT INTO mochidock_libraries(owner_id,version,body) VALUES(?,1,?)"), c.owner(), string(data))
	} else {
		err = one(tx.ExecContext(ctx, c.store.bind("UPDATE mochidock_libraries SET version=version+1,body=? WHERE owner_id=? AND version=?"), string(data), c.owner(), current.Version))
	}
	if err != nil {
		return err
	}
	if extra != nil {
		if err = extra(tx); err != nil {
			return err
		}
	}
	seen := map[string]bool{}
	now := time.Now().UnixNano()
	for n := range items {
		i := &items[n]
		if seen[i.ID] || !known[i.Workspace()] || !i.Valid() || i.Version < 0 || i.Version >= 2147483647 {
			return ErrInvalid
		}
		seen[i.ID] = true
		i.Version++
		b, e := json.Marshal(i)
		if e != nil || len(b) > 512<<10 {
			return ErrInvalid
		}
		if i.Version == 1 {
			fields, values := "id,version,body,created", "?,?,?,?"
			if c.store.scoped {
				fields = "owner_id," + fields
				values = "?," + values
			}
			_, err = tx.ExecContext(ctx, c.store.bind("INSERT INTO "+c.table+" ("+fields+") VALUES ("+values+")"), append(slices.Clone(c.args), i.ID, 1, string(b), now-int64(n))...)
		} else {
			err = c.change(ctx, tx, "UPDATE "+c.table+" SET body=?,version=?", i.ID, i.Version-1, string(b), i.Version)
		}
		if err != nil {
			return err
		}
	}
	return tx.Commit()
}
func one(result sql.Result, err error) error {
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
func (c Collection) change(ctx context.Context, tx *sql.Tx, q, id string, version int, args ...any) error {
	args = append(args, c.args...)
	return one(tx.ExecContext(ctx, c.store.bind(q+" WHERE "+c.where+" AND id=? AND version=?"), append(args, id, version)...))
}
