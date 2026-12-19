package metadata

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"

	"github.com/lymboy/mochidock/internal/catalog"
	"golang.org/x/net/html"
)

var denied = errors.New("restricted destination")

// Resolve once and dial the checked IP directly, including on redirects.
func publicDial(ctx context.Context, network, addr string) (net.Conn, error) {
	host, port, e := net.SplitHostPort(addr)
	if e != nil || port != "80" && port != "443" {
		return nil, denied
	}
	ips, e := net.DefaultResolver.LookupNetIP(ctx, "ip4", host)
	if e != nil {
		return nil, e
	}
	for _, ip := range ips {
		ip = ip.Unmap()
		if !ip.Is4() || !ip.IsGlobalUnicast() || ip.IsPrivate() {
			continue
		}
		blocked := false
		for _, cidr := range []string{"0.0.0.0/8", "100.64.0.0/10", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "240.0.0.0/4", "168.63.129.16/32"} {
			if netip.MustParsePrefix(cidr).Contains(ip) {
				blocked = true
				break
			}
		}
		if !blocked {
			return (&net.Dialer{}).DialContext(ctx, "tcp4", net.JoinHostPort(ip.String(), port))
		}
	}
	return nil, denied
}

type Service struct {
	slots     chan struct{}
	client    http.Client
	generator *generator
}

func New(limit int, timeout time.Duration, endpoint, key string) (*Service, error) {
	g, err := newGenerator(endpoint, key)
	if err != nil {
		return nil, err
	}
	slots := make(chan struct{}, limit)
	client := http.Client{Timeout: timeout, Transport: &http.Transport{DialContext: publicDial, DisableKeepAlives: true, MaxResponseHeaderBytes: 65536}, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 3 || !catalog.ValidURL(req.URL.String()) {
			return denied
		}
		return nil
	}}
	return &Service{slots, client, g}, nil
}
func (s *Service) Preview(w http.ResponseWriter, r *http.Request, owner string) {
	select {
	case s.slots <- struct{}{}:
		defer func() { <-s.slots }()
	default:
		http.Error(w, "busy", 429)
		return
	}
	b, e := io.ReadAll(io.LimitReader(r.Body, 4097))
	if e != nil || len(b) > 4096 || !catalog.ValidURL(string(b)) {
		http.Error(w, "invalid URL", 400)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), s.client.Timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, string(b), nil)
	if err != nil {
		http.Error(w, "invalid URL", 400)
		return
	}
	res, err := s.client.Do(req)
	if err != nil {
		http.Error(w, "unavailable", 422)
		return
	}
	defer res.Body.Close()

	self, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		self = r.Host
	}
	domain := homepageDomain(req.URL, self)
	if domain != homepageDomain(res.Request.URL, self) {
		domain = ""
	}
	wantGuide := s.generator != nil && r.Header.Get("X-Guide") == "1" && publicPage(req.URL) && publicPage(res.Request.URL)

	var meta metadata
	var page source
	switch {
	case res.StatusCode == 200 && strings.Contains(strings.ToLower(res.Header.Get("Content-Type")), "text/html"):
		z := html.NewTokenizer(io.LimitReader(res.Body, 512<<10))
		meta = readHead(z, res)
		// A complete preview never needs a paid request, even when the
		// client asks for a ticket or other fields are still empty.
		wantGuide = wantGuide && (meta.Name == "" || meta.Description == "")
		if wantGuide && !meta.Challenge {
			var ok bool
			page, ok = extract(z, meta.Name, meta.Description)
			if !ok {
				wantGuide = false
			}
		}
	case domain != "" && (res.StatusCode == 403 || res.StatusCode == 429 || res.StatusCode == 503):
		meta.Challenge = true
	default:
		http.Error(w, "no HTML", 422)
		return
	}

	if domain != "" && meta.Logo == "" {
		meta.Logo = req.URL.Scheme + "://" + req.URL.Host + "/favicon.ico"
	}
	if wantGuide {
		// If there is no page content, offer the model only the public domain.
		// Never attach a verification page or invent a summary for a deep link.
		if page.Summary == "" && len(page.Excerpt) < 50 {
			page.Domain = domain
		}
		if page.Domain != "" || page.Title != "" || page.Summary != "" || page.Excerpt != "" {
			meta.GuideTicket = s.generator.issue(owner, page)
		}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(meta)
}

type metadata struct {
	Name, Description, Logo string
	Challenge               bool   `json:",omitempty"`
	GuideTicket             string `json:",omitempty"`
}

// Keep independently useful fields from the HTML, Open Graph and Twitter cards.
func readHead(z *html.Tokenizer, res *http.Response) metadata {
	var fields = make(map[string]string)
	var icon string
loop:
	for {
		switch z.Next() {
		case html.ErrorToken:
			break loop
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			if t.Data == "body" {
				break loop
			}
			if t.Data == "title" && z.Next() == html.TextToken {
				fields["title"] = strings.TrimSpace(string(z.Text()))
				continue
			}
			if t.Data != "meta" && t.Data != "link" {
				continue
			}
			a := make(map[string]string)
			for _, v := range t.Attr {
				a[v.Key] = strings.TrimSpace(v.Val)
			}
			if t.Data == "meta" && a["content"] != "" {
				key := a["property"]
				if key == "" {
					key = a["name"]
				}
				if key = strings.ToLower(key); key != "title" {
					fields[key] = a["content"]
				}
			}
			if t.Data == "link" && strings.Contains(strings.ToLower(a["rel"]), "icon") && a["href"] != "" && icon == "" {
				if u, err := res.Request.URL.Parse(a["href"]); err == nil && u.Host == res.Request.URL.Host && catalog.ValidURL(u.String()) {
					icon = u.String()
				}
			}
		}
	}
	first := func(keys ...string) string {
		for _, key := range keys {
			if fields[key] != "" {
				return fields[key]
			}
		}
		return ""
	}
	name := first("og:title", "title", "twitter:title", "og:site_name", "application-name")
	if challenge.MatchString(fields["title"]) || challenge.MatchString(name) {
		return metadata{Challenge: true}
	}
	return metadata{Name: name, Description: first("og:description", "description", "twitter:description"), Logo: icon}
}
