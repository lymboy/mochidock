// Package transport applies the same access policy to all resource endpoints.
package transport

import (
	"net"
	"net/http"
	"strings"

	"github.com/lymboy/mochidock/internal/metadata"
	"github.com/lymboy/mochidock/internal/storage"
)

type Identity interface {
	Register(*http.ServeMux)
	Principal(http.ResponseWriter, *http.Request) (string, bool)
}

func Handler(store *storage.Store, host string, identity Identity, preview *metadata.Service) http.Handler {
	mux := http.NewServeMux()
	health(mux, store)
	if identity != nil {
		identity.Register(mux)
		mux.HandleFunc("GET /api/access", func(w http.ResponseWriter, r *http.Request) {
			if _, ok := identity.Principal(w, r); ok {
				w.WriteHeader(http.StatusNoContent)
			}
		})
	} else {
		mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
			respond(w, map[string]string{"mode": "personal"}, nil)
		})
	}
	authenticated := func(fn func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			size := int64(512 << 10)
			if r.URL.Path == "/api/library" {
				size = 32 << 20
			}
			r.Body = http.MaxBytesReader(w, r.Body, size)
			var owner string
			if identity != nil {
				var ok bool
				owner, ok = identity.Principal(w, r)
				if !ok {
					return
				}
			}
			fn(w, r, owner)
		}
	}
	protect := func(fn operation) http.HandlerFunc {
		return authenticated(func(w http.ResponseWriter, r *http.Request, owner string) {
			collection, err := store.For(owner)
			if err == nil {
				err = fn(w, r, collection)
			}
			result(w, err)
		})
	}
	mux.HandleFunc("GET /api/library", protect(snapshot))
	mux.HandleFunc("PUT /api/library", protect(apply))
	mux.HandleFunc("GET /api/items", protect(list))
	mux.HandleFunc("POST /api/search", protect(searchCollection))
	mux.HandleFunc("PUT /api/items", protect(save))
	mux.HandleFunc("DELETE /api/items/{id}/{version}", protect(remove))
	mux.HandleFunc("POST /api/preview", authenticated(preview.Preview))
	mux.HandleFunc("POST /api/guide", authenticated(preview.Guide))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h, _, _ := net.SplitHostPort(r.Host)
		if h == "" {
			h = r.Host
		}
		if h != "localhost" && h != "127.0.0.1" && h != "::1" && (host == "" || !strings.EqualFold(h, host)) {
			http.Error(w, "untrusted host", 403)
			return
		}
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: http: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		w.Header().Set("Cache-Control", "no-store")
		if strings.HasPrefix(r.URL.Path, "/api/") && r.Header.Get("X-Mochi") != "1" {
			http.Error(w, "missing client header", 403)
			return
		}
		mux.ServeHTTP(w, r)
	})
}
