package storage

import (
	"context"
	"database/sql"
	"errors"
)

// LocalPassword initializes the single-user login once, including across restarts.
func (s *Store) LocalPassword(ctx context.Context, initial func() ([]byte, error)) ([]byte, error) {
	if s.scoped {
		return nil, errors.New("local account disabled in scoped mode")
	}
	if _, err := s.db.ExecContext(ctx, "CREATE TABLE IF NOT EXISTS mochidock_local_account (id INTEGER PRIMARY KEY, password_hash VARCHAR(128) NOT NULL)"); err != nil {
		return nil, err
	}
	var hash []byte
	err := s.db.QueryRowContext(ctx, "SELECT password_hash FROM mochidock_local_account WHERE id=1").Scan(&hash)
	if !errors.Is(err, sql.ErrNoRows) {
		return hash, err
	}
	hash, err = initial()
	if err != nil {
		return nil, err
	}
	_, err = s.db.ExecContext(ctx, s.bind("INSERT INTO mochidock_local_account (id,password_hash) VALUES (1,?)"), string(hash))
	return hash, err
}

func (s *Store) ChangePassword(ctx context.Context, old, next []byte) error {
	result, err := s.db.ExecContext(ctx, s.bind("UPDATE mochidock_local_account SET password_hash=? WHERE id=1 AND password_hash=?"), string(next), string(old))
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
