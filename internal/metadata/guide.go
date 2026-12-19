package metadata

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type source struct {
	Title   string `json:"title"`
	Summary string `json:"summary"`
	Excerpt string `json:"excerpt"`
}

type guide struct {
	Description string
	Group       string
	Tags        []string
	Notes       string
}

type ticket struct {
	owner string
	page  source
}

// Only server-extracted pages can reach the generator. Tickets are short-lived,
// single-use, scoped to the caller, and never placed in URLs or persistent storage.
type generator struct {
	endpoint, key string
	client        *http.Client
	mu            sync.Mutex
	pending       map[string]ticket
	window        time.Time
	calls         int
	slots         chan struct{}
}

func newGenerator(endpoint, key string) (*generator, error) {
	if endpoint == "" && key == "" {
		return nil, nil
	}
	u, err := url.Parse(endpoint)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
		!(u.Scheme == "https" || u.Scheme == "http" && u.Hostname() == "127.0.0.1") ||
		len(strings.TrimSpace(key)) < 32 {
		return nil, errors.New("GUIDE_URL requires HTTPS or loopback HTTP and a GUIDE_KEY of at least 32 characters")
	}
	return &generator{
		endpoint: endpoint, key: key, pending: make(map[string]ticket), slots: make(chan struct{}, 2),
		client: &http.Client{Timeout: 15 * time.Second, Transport: &http.Transport{IdleConnTimeout: 30 * time.Second},
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
	}, nil
}

func (g *generator) issue(owner string, page source) string {
	g.mu.Lock()
	defer g.mu.Unlock()
	if len(g.pending) >= 64 {
		return ""
	}
	id := rand.Text()
	g.pending[id] = ticket{owner, page}
	time.AfterFunc(30*time.Second, func() {
		g.mu.Lock()
		delete(g.pending, id)
		g.mu.Unlock()
	})
	return id
}

func (g *generator) take(owner, id string) (source, int) {
	g.mu.Lock()
	defer g.mu.Unlock()
	t, ok := g.pending[id]
	if !ok || t.owner != owner {
		return source{}, 410
	}
	delete(g.pending, id)
	if time.Since(g.window) >= time.Minute {
		g.window = time.Now()
		g.calls = 0
	}
	if g.calls >= 8 {
		return source{}, 429
	}
	g.calls++
	return t.page, 200
}

func (s *Service) Guide(w http.ResponseWriter, r *http.Request, owner string) {
	g := s.generator
	if g == nil {
		http.NotFound(w, r)
		return
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 65))
	if err != nil || len(b) > 64 {
		http.Error(w, "invalid ticket", 400)
		return
	}
	page, status := g.take(owner, string(b))
	if status != 200 {
		http.Error(w, "unavailable", status)
		return
	}
	select {
	case g.slots <- struct{}{}:
		defer func() { <-g.slots }()
	default:
		http.Error(w, "busy", 429)
		return
	}
	result, err := g.generate(r.Context(), page)
	if err != nil {
		http.Error(w, "guide unavailable", 502)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

var unsafeOutput = regexp.MustCompile(`(?i)://|[<>@]|[\x00-\x09\x0b-\x1f]`)

func (g *generator) generate(ctx context.Context, page source) (guide, error) {
	b, err := json.Marshal(page)
	if err != nil {
		return guide{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, g.endpoint, bytes.NewReader(b))
	if err != nil {
		return guide{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Guide-Key", g.key)
	res, err := g.client.Do(req)
	if err != nil {
		return guide{}, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return guide{}, denied
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 16385))
	var out guide
	if err != nil || len(data) > 16384 || json.Unmarshal(data, &out) != nil {
		return guide{}, denied
	}
	valid := func(v string, n int) bool {
		return strings.TrimSpace(v) != "" && utf8.RuneCountInString(v) <= n && !unsafeOutput.MatchString(v)
	}
	if !valid(out.Description, 140) || !valid(out.Group, 24) || !valid(out.Notes, 600) || len(out.Tags) == 0 || len(out.Tags) > 5 {
		return guide{}, denied
	}
	for _, t := range out.Tags {
		if !valid(t, 32) || strings.ContainsAny(t, ",， \t\n") {
			return guide{}, denied
		}
	}
	return out, nil
}
