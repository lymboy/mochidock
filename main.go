package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"regexp"
	"strings"
	"syscall"
	"time"

	_ "github.com/go-sql-driver/mysql"
	_ "github.com/lib/pq"
	_ "github.com/mattn/go-sqlite3"
)

type Link struct{ Label, URL string }
type Item struct {
	ID, Name, Description, Group, Logo, Notes string
	Tags                                      []string
	Links, Docs                               []Link
	Star                                      bool
	Version                                   int
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}
func validURL(s string) bool {
	u, e := url.Parse(s)
	return e == nil && u.Hostname() != "" && u.User == nil && (u.Scheme == "https" || u.Scheme == "http") && !strings.ContainsAny(s, "\\\r\n\t")
}

var uuid = regexp.MustCompile("^[a-f0-9-]{36}$")
var image = regexp.MustCompile("^data:image/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$")

func (i Item) valid() bool {
	if !uuid.MatchString(i.ID) || strings.TrimSpace(i.Name) == "" || len(i.Links) == 0 || i.Tags == nil || i.Docs == nil {
		return false
	}
	if i.Logo != "" && !validURL(i.Logo) && !image.MatchString(i.Logo) {
		return false
	}
	for _, l := range append(i.Links, i.Docs...) {
		if !validURL(l.URL) || strings.TrimSpace(l.Label) == "" {
			return false
		}
	}
	return true
}
func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter) { http.Error(w, "storage error", 500) }
func main() {
	driver := env("DB_DRIVER", "sqlite3")
	dsn := os.Getenv("DB_DSN")
	column := "TEXT"
	switch driver {
	case "sqlite3":
		if dsn == "" {
			check(os.MkdirAll("data", 0700))
			dsn = "data/mochi.db?_busy_timeout=5000&_journal_mode=WAL"
		}
	case "mysql":
		column = "MEDIUMTEXT"
	case "postgres":
	default:
		log.Fatal("unknown DB_DRIVER")
	}
	if dsn == "" {
		log.Fatal("DB_DSN required")
	}
	db, e := sql.Open(driver, dsn)
	check(e)
	defer db.Close()
	db.SetMaxOpenConns(4)
	_, e = db.Exec("CREATE TABLE IF NOT EXISTS resources (id VARCHAR(36) PRIMARY KEY, version INTEGER NOT NULL, body " + column + " NOT NULL, created BIGINT NOT NULL)")
	check(e)
	bind := func(s string) string {
		if driver == "postgres" {
			for n := 1; strings.Contains(s, "?"); n++ {
				s = strings.Replace(s, "?", fmt.Sprintf("$%d", n), 1)
			}
		}
		return s
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/items", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.QueryContext(r.Context(), "SELECT body FROM resources ORDER BY created DESC")
		if err != nil {
			fail(w)
			return
		}
		defer rows.Close()
		out := []json.RawMessage{}
		for rows.Next() {
			var b []byte
			if rows.Scan(&b) != nil {
				fail(w)
				return
			}
			out = append(out, b)
		}
		if rows.Err() != nil {
			fail(w)
			return
		}
		reply(w, out)
	})
	mux.HandleFunc("PUT /api/items", func(w http.ResponseWriter, r *http.Request) {
		var i Item
		if json.NewDecoder(r.Body).Decode(&i) != nil || !i.valid() {
			http.Error(w, "invalid resource", 400)
			return
		}
		i.Version++
		b, _ := json.Marshal(i)
		if i.Version == 1 {
			_, err := db.ExecContext(r.Context(), bind("INSERT INTO resources(id,version,body,created) VALUES(?,?,?,?)"), i.ID, 1, string(b), time.Now().UnixNano())
			if err != nil {
				fail(w)
				return
			}
		} else {
			if !changed(w, db, r, bind("UPDATE resources SET body=?,version=? WHERE id=? AND version=?"), string(b), i.Version, i.ID, i.Version-1) {
				return
			}
		}
		reply(w, i)
	})
	mux.HandleFunc("DELETE /api/items/{id}/{version}", func(w http.ResponseWriter, r *http.Request) {
		if changed(w, db, r, bind("DELETE FROM resources WHERE id=? AND version=?"), r.PathValue("id"), r.PathValue("version")) {
			reply(w, true)
		}
	})
	mux.HandleFunc("POST /api/preview", preview)
	mux.Handle("/", http.FileServer(http.Dir("web/dist")))
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, _ := net.SplitHostPort(r.Host)
		if host == "" {
			host = r.Host
		}
		if host != "localhost" && host != "127.0.0.1" && host != "::1" && host != os.Getenv("APP_HOST") {
			http.Error(w, "untrusted host", 403)
			return
		}
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: http: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
			if r.Header.Get("X-Mochi") != "1" {
				http.Error(w, "missing header", 403)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
		}
		mux.ServeHTTP(w, r)
	})
	s := &http.Server{Addr: env("LISTEN", "127.0.0.1:8080"), Handler: handler, ReadTimeout: 10 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() { <-ctx.Done(); s.Close() }()
	log.Print("MochiDock ", s.Addr)
	if err := s.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		check(err)
	}
}
func changed(w http.ResponseWriter, db *sql.DB, r *http.Request, q string, args ...any) bool {
	result, e := db.ExecContext(r.Context(), q, args...)
	if e != nil {
		fail(w)
		return false
	}
	n, e := result.RowsAffected()
	if e != nil || n != 1 {
		http.Error(w, "reload required", 409)
		return false
	}
	return true
}
