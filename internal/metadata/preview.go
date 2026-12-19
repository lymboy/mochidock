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
	profile, known := homepage(req.URL)
	wantGuide := s.generator != nil && r.Header.Get("X-Guide") == "1" && publicPage(req.URL)
	result := map[string]string{}
	respond := func(title, description, icon string, page *source) {
		if known {
			if title == "" || challenge.MatchString(title) {
				resolved := s.about(ctx, profile)
				title, description, icon = resolved.Title, resolved.Summary, profile.icon
				page = &resolved
				result["Source"] = "profile"
			}
			if description == "" {
				description = profile.page.Summary
				result["Source"] = "profile"
			}
			if icon == "" {
				icon = profile.icon
			}
			if page == nil && result["Source"] == "profile" {
				page = &profile.page
			}
		}
		result["Name"], result["Description"], result["Logo"] = title, description, icon
		if wantGuide && page != nil {
			if id := s.generator.issue(owner, *page); id != "" {
				result["GuideTicket"] = id
			}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(result)
	}
	res, e := s.client.Do(req)
	if e != nil {
		if known {
			respond("", "", "", nil)
			return
		}
		http.Error(w, "unavailable", 422)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || !strings.Contains(res.Header.Get("Content-Type"), "text/html") {
		if known {
			respond("", "", "", nil)
			return
		}
		http.Error(w, "no HTML", 422)
		return
	}
	z := html.NewTokenizer(io.LimitReader(res.Body, 512<<10))
	var title, description, icon, siteName string
	var article *source
loop:
	for {
		switch z.Next() {
		case html.ErrorToken:
			break loop
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			a := map[string]string{}
			for _, v := range t.Attr {
				a[v.Key] = v.Val
			}
			switch t.Data {
			case "body":
				if title == "" {
					title = siteName
				}
				if wantGuide && publicPage(res.Request.URL) && !challenge.MatchString(strings.TrimSpace(title)) {
					if page, ok := extract(z, title, description); ok {
						article = &page
					}
				}
				break loop
			case "title":
				if title == "" && z.Next() == html.TextToken {
					title = z.Token().Data
				}
			case "meta":
				if a["property"] == "og:site_name" || a["name"] == "application-name" && siteName == "" {
					siteName = a["content"]
				}
				if a["property"] == "og:title" {
					title = a["content"]
				}
				if a["property"] == "og:description" || description == "" && a["name"] == "description" {
					description = a["content"]
				}
			case "link":
				if strings.Contains(a["rel"], "icon") && a["href"] != "" && icon == "" {
					if u, err := res.Request.URL.Parse(a["href"]); err == nil && u.Host == res.Request.URL.Host && catalog.ValidURL(u.String()) {
						icon = u.String()
					}
				}
			}
		}
	}
	respond(strings.TrimSpace(title), strings.TrimSpace(description), icon, article)
}
