// Command oidc implements the loopback session verifier for MochiDock.
package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/lymboy/mochidock/deploy/oidc/bridge"
)

func main() {
	client, err := bridge.New(context.Background(), os.Getenv)
	if err != nil {
		log.Fatal(err)
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "18768"
	}
	server := http.Server{
		Addr: "127.0.0.1:" + port, Handler: client.Handler(true),
		ReadHeaderTimeout: 4 * time.Second, WriteTimeout: 22 * time.Second, IdleTimeout: 45 * time.Second,
	}
	log.Fatal(server.ListenAndServe())
}
