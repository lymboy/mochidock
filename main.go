package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/lymboy/mochidock/internal/session"
	"github.com/lymboy/mochidock/internal/storage"
	"github.com/lymboy/mochidock/internal/transport"
)

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	if len(os.Args) == 2 && os.Args[1] == "check" {
		client := http.Client{Timeout: 3 * time.Second}
		response, err := client.Get("http://127.0.0.1:" + env("HEALTH_PORT", "8080") + "/health/ready")
		if err != nil || response.StatusCode != 204 {
			os.Exit(1)
		}
		response.Body.Close()
		return
	}
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	preview, err := previewHandler()
	if err != nil {
		return err
	}
	var identity transport.Identity
	switch env("AUTH_MODE", "personal") {
	case "personal":
		if os.Getenv("SESSION_URL") != "" {
			return errors.New("set AUTH_MODE=external with SESSION_URL")
		}
	case "external":
		identity, err = session.New(os.Getenv("SESSION_URL"), os.Getenv("ACCOUNT_PATH"))
		if err != nil {
			return err
		}
	default:
		return errors.New("unsupported AUTH_MODE")
	}
	startup, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	store, err := storage.Open(startup, env("DB_DRIVER", "sqlite3"), os.Getenv("DB_DSN"), identity != nil)
	if err != nil {
		return err
	}
	defer store.Close()
	server := &http.Server{
		Addr:              env("LISTEN", "127.0.0.1:8080"),
		Handler:           transport.Handler(store, os.Getenv("APP_HOST"), identity, preview),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second,
	}
	done := make(chan error, 1)
	go func() { done <- server.ListenAndServe() }()
	log.Printf("MochiDock listening on %s, shared login=%t", server.Addr, identity != nil)
	select {
	case <-ctx.Done():
		drain, finish := context.WithTimeout(context.Background(), 15*time.Second)
		defer finish()
		return server.Shutdown(drain)
	case err := <-done:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	}
}
