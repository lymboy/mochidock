//go:build cgo

// Command desktop bundles the production React build and the same catalog API as Docker.
package main

import (
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/lymboy/mochidock/internal/metadata"
	"github.com/lymboy/mochidock/internal/storage"
	"github.com/lymboy/mochidock/internal/transport"
)

//go:embed dist
var ui embed.FS

func main() {
	filename := flag.String("config", os.Getenv("MOCHI_CONFIG"), "path to application.properties")
	quiet := flag.Bool("no-browser", false, "run only the loopback service, without window or tray")
	flag.Parse()
	cfg, err := load(*filename)
	if err == nil {
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		err = run(ctx, cfg, !*quiet)
		stop()
	}
	if err != nil {
		log.Print(err)
		if !*quiet {
			showError(err.Error())
		}
		os.Exit(1)
	}
}

func run(ctx context.Context, c config, graphical bool) error {
	fmt.Println("MochiDock  |  " + c.file)
	listener, err := net.Listen("tcp4", c.address)
	if err != nil {
		return fmt.Errorf("cannot listen on %s; check for another instance or change server.port: %w", c.address, err)
	}
	defer listener.Close()
	preview, err := metadata.New(c.concurrency, 6*time.Second, c.values["GUIDE_URL"], c.values["GUIDE_KEY"])
	if err != nil {
		return err
	}
	startup, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	store, err := storage.Open(startup, c.driver, c.dsn, c.mode == "oidc")
	if err != nil {
		return errors.New("database unavailable; check db.driver, db.dsn and file permissions")
	}
	defer store.Close()
	id, err := newIdentity(ctx, c, store)
	if err != nil {
		return fmt.Errorf("cannot start %s login: %w", c.mode, err)
	}
	api := transport.Handler(store, "", id, preview)
	var shell *desktopShell
	if graphical {
		shell = newShell(c)
	}
	server := http.Server{Handler: handler(c, id, api, shell), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 25 * time.Second, IdleTimeout: 60 * time.Second}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	fmt.Printf("Open %s/  |  %s  |  %s\nPress Ctrl+C to stop.\n", c.origin, c.mode, c.driver)
	if graphical {
		err = shell.run(ctx, c)
	} else {
		select {
		case <-ctx.Done():
		case err := <-done:
			return err
		}
	}
	drain, finish := context.WithTimeout(context.Background(), 15*time.Second)
	defer finish()
	return errors.Join(err, server.Shutdown(drain))
}

func handler(c config, id identity, api http.Handler, shell *desktopShell) http.Handler {
	dir, _ := fs.Sub(ui, "dist")
	assets := http.FileServerFS(dir)
	auth := http.StripPrefix("/auth", id.auth)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != c.address {
			http.Error(w, "invalid host", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "same-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: http: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		p := r.URL.Path
		switch {
		case strings.HasPrefix(p, "/api/"), strings.HasPrefix(p, "/health/"):
			api.ServeHTTP(w, r)
		case strings.HasPrefix(p, "/auth/"):
			auth.ServeHTTP(w, r)
		case r.Method != "GET" && r.Method != "HEAD":
			http.Error(w, "method not allowed", 405)
		case p == "/":
			_, status := id.current(r)
			if status == 401 {
				http.Redirect(w, r, "/auth/entry", 302)
				return
			}
			if status != 204 {
				http.Error(w, "identity unavailable", status)
				return
			}
			if shell != nil && c.webview {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.Write(shell.index)
				return
			}
			assets.ServeHTTP(w, r)
		case p == "/desktop.js" && shell != nil && c.webview:
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
			w.Write(nativeScript)
		case p == "/bunny.svg" || p == "/studio.svg" || strings.HasPrefix(p, "/assets/") && fs.ValidPath(p[1:]) && !strings.Contains(p[8:], "/"):
			assets.ServeHTTP(w, r)
		default:
			http.NotFound(w, r)
		}
	})
}
