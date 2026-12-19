package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"

	"github.com/lymboy/mochidock/deploy/oidc/bridge"
	"github.com/lymboy/mochidock/internal/storage"
)

type identity struct {
	auth    http.Handler
	current func(*http.Request) (string, int)
}

func newIdentity(ctx context.Context, c config, store *storage.Store) (identity, error) {
	if c.mode == "oidc" {
		client, err := bridge.New(ctx, func(k string) string { return c.values[k] })
		if err != nil {
			return identity{}, err
		}
		return identity{client.Handler(false), client.Subject}, nil
	}
	local, err := newLocal(ctx, c.origin, store)
	if err != nil {
		return identity{}, err
	}
	return identity{local.routes(), local.current}, nil
}

func (id identity) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"mode":"external","account":"/auth/account"}`))
	})
}

func (id identity) Principal(w http.ResponseWriter, r *http.Request) (string, bool) {
	subject, status := id.current(r)
	if status != 204 {
		http.Error(w, http.StatusText(status), status)
		return "", false
	}
	if subject == "" {
		return "", true
	} // Local collections retain the original personal table.
	digest := sha256.Sum256([]byte(subject))
	return hex.EncodeToString(digest[:]), true
}
