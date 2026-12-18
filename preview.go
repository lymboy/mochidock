package main

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/lymboy/mochidock/internal/metadata"
)

// Bound outbound concurrency independently of the HTTP server's client count.
func previewHandler() (http.HandlerFunc, error) {
	limit, err := strconv.Atoi(env("PREVIEW_CONCURRENCY", "4"))
	if err != nil || limit < 1 || limit > 32 {
		return nil, fmt.Errorf("PREVIEW_CONCURRENCY must be between 1 and 32")
	}
	return metadata.New(limit, 6*time.Second), nil
}
