// Package session implements a local authorization subrequest protocol.
// The verifier, not the browser, supplies the stable subject identifier.
package session

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type External struct {
	endpoint string
	account  string
	client   http.Client
}

func New(endpoint, account string) (*External, error) {
	u, err := url.Parse(endpoint)
	if err != nil || u.Scheme != "http" || u.Hostname() != "127.0.0.1" || u.Port() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return nil, errors.New("SESSION_URL must be a loopback HTTP URL with a port")
	}
	page, err := url.ParseRequestURI(account)
	if err != nil || page.Host != "" || !strings.HasPrefix(account, "/") || strings.HasPrefix(account, "//") || strings.ContainsAny(page.Path, "\\\r\n") {
		return nil, errors.New("ACCOUNT_PATH must be a same-origin absolute path")
	}
	return &External{endpoint, account, http.Client{Timeout: 10 * time.Second, Transport: &http.Transport{MaxConnsPerHost: 16, IdleConnTimeout: 30 * time.Second}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, nil
}
func (e *External) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"mode": "external", "account": e.account})
	})
}
func (e *External) Principal(w http.ResponseWriter, r *http.Request) (string, bool) {
	if r.Header.Get("Cookie") == "" {
		http.Error(w, "login required", 401)
		return "", false
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, e.endpoint, nil)
	if err != nil {
		http.Error(w, "identity unavailable", 503)
		return "", false
	}
	req.Header.Set("Cookie", r.Header.Get("Cookie"))
	res, err := e.client.Do(req)
	if err != nil {
		http.Error(w, "identity unavailable", 503)
		return "", false
	}
	defer res.Body.Close()
	if res.StatusCode == 401 || res.StatusCode == 403 {
		http.Error(w, "login required", 401)
		return "", false
	}
	subject := res.Header.Get("X-Subject")
	if res.StatusCode != 204 || strings.TrimSpace(subject) == "" || len(subject) > 256 {
		http.Error(w, "identity unavailable", 503)
		return "", false
	}
	digest := sha256.Sum256([]byte(subject))
	return hex.EncodeToString(digest[:]), true
}
