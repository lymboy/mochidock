// Package bridge provides the OIDC client shared by the sidecar and bundled app.
package bridge

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"html/template"
	"log"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

const (
	sessionCookie = "__Secure-MochiSession"
	flowCookie    = "__Secure-MochiFlow-"
)

type flow struct {
	binding, nonce, verifier string
	expires                  time.Time
}

type session struct {
	subject, access, csrf string
	expires               time.Time
}

type Bridge struct {
	provider                      *oidc.Provider
	verifier                      *oidc.IDTokenVerifier
	config                        oauth2.Config
	origin, path, revoke, account string
	client                        *http.Client
	mu                            sync.Mutex
	flows                         map[string]flow
	sessions                      map[string]session
}

func validOrigin(u *url.URL) bool {
	return u.Hostname() != "" && u.User == nil && u.RawQuery == "" && u.Fragment == "" &&
		(u.Scheme == "https" || u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))
}

func New(parent context.Context, get func(string) string) (*Bridge, error) {
	base, err := url.Parse(get("APP_URL"))
	if err != nil || !validOrigin(base) || !strings.HasSuffix(base.Path, "/") || strings.ContainsAny(base.Path, ";\\") || strings.Contains(base.Path, "..") {
		return nil, errors.New("invalid APP_URL (expected a trailing slash)")
	}
	issuer, err := url.Parse(get("OIDC_ISSUER"))
	if err != nil || !validOrigin(issuer) {
		return nil, errors.New("invalid OIDC_ISSUER")
	}
	id, secret := get("OIDC_CLIENT_ID"), get("OIDC_CLIENT_SECRET")
	if id == "" || secret == "" {
		return nil, errors.New("client credentials missing")
	}
	b := &Bridge{client: &http.Client{Timeout: 6 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
		path: base.Path, origin: base.Scheme + "://" + base.Host, flows: map[string]flow{}, sessions: map[string]session{}}
	if account := get("ACCOUNT_URL"); account != "" {
		u, e := url.Parse(account)
		if e != nil || !validOrigin(u) {
			return nil, errors.New("invalid ACCOUNT_URL")
		}
		b.account = account
	}
	ctx := oidc.ClientContext(parent, b.client)
	b.provider, err = oidc.NewProvider(ctx, issuer.String())
	if err != nil {
		return nil, errors.New("OIDC discovery failed")
	}
	var meta struct {
		Revocation string `json:"revocation_endpoint"`
	}
	if b.provider.Claims(&meta) != nil {
		return nil, errors.New("invalid provider metadata")
	}
	b.revoke = meta.Revocation
	endpoint := b.provider.Endpoint()
	for _, raw := range []string{endpoint.AuthURL, endpoint.TokenURL, b.provider.UserInfoEndpoint(), b.revoke} {
		u, err := url.Parse(raw)
		if err != nil || !validOrigin(u) || (issuer.Scheme == "https" && u.Scheme != "https") {
			return nil, errors.New("invalid or missing provider endpoint")
		}
	}
	endpoint.AuthStyle = oauth2.AuthStyleInHeader
	b.config = oauth2.Config{ClientID: id, ClientSecret: secret, Endpoint: endpoint, RedirectURL: base.String() + "auth/callback", Scopes: []string{oidc.ScopeOpenID}}
	b.verifier = b.provider.VerifierContext(ctx, &oidc.Config{ClientID: id})
	go b.sweep(parent)
	return b, nil
}

func (b *Bridge) cookie(w http.ResponseWriter, name, value string, seconds int) {
	http.SetCookie(w, &http.Cookie{Name: name, Value: value, MaxAge: seconds, Path: b.path, Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode})
}

func (b *Bridge) start(w http.ResponseWriter, r *http.Request) {
	state := rand.Text()
	f := flow{rand.Text(), rand.Text(), oauth2.GenerateVerifier(), time.Now().Add(5 * time.Minute)}
	b.mu.Lock()
	if len(b.flows) >= 2048 {
		b.mu.Unlock()
		http.Error(w, "登录请求过多，请稍后重试", 429)
		return
	}
	b.flows[state] = f
	b.mu.Unlock()
	b.cookie(w, flowCookie+state, f.binding, 300)
	http.Redirect(w, r, b.config.AuthCodeURL(state, oidc.Nonce(f.nonce), oauth2.S256ChallengeOption(f.verifier)), http.StatusFound)
}

func (b *Bridge) callback(w http.ResponseWriter, r *http.Request) {
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(q["state"]) != 1 || len(q["code"]) != 1 || q.Get("code") == "" || q.Has("error") {
		http.Error(w, "授权未完成，请返回应用重新登录", 400)
		return
	}
	state := q.Get("state")
	cookie, err := r.Cookie(flowCookie + state)
	b.mu.Lock()
	f, ok := b.flows[state]
	if err != nil || !ok || f.binding != cookie.Value || !time.Now().Before(f.expires) {
		b.mu.Unlock()
		http.Error(w, "登录请求已失效，请重新发起登录", 400)
		return
	}
	delete(b.flows, state)
	b.mu.Unlock()
	b.cookie(w, flowCookie+state, "", -1)
	ctx := oidc.ClientContext(r.Context(), b.client)
	tok, err := b.config.Exchange(ctx, q.Get("code"), oauth2.VerifierOption(f.verifier))
	if err != nil || !tok.Valid() || tok.Expiry.IsZero() {
		http.Error(w, "授权码兑换失败，请重新登录", 401)
		return
	}
	raw, _ := tok.Extra("id_token").(string)
	identity, err := b.verifier.Verify(ctx, raw)
	if err != nil || identity.Nonce != f.nonce || identity.Subject == "" || len(identity.Audience) != 1 ||
		(identity.AccessTokenHash != "" && identity.VerifyAccessToken(tok.AccessToken) != nil) {
		http.Error(w, "身份验证失败", 401)
		return
	}
	s := session{identity.Subject, tok.AccessToken, rand.Text(), tok.Expiry}
	if status := b.check(r.Context(), s); status != 204 {
		http.Error(w, "无法确认用户身份", status)
		return
	}
	sid := rand.Text()
	b.mu.Lock()
	if old, e := r.Cookie(sessionCookie); e == nil {
		delete(b.sessions, old.Value)
	}
	b.sessions[sid] = s
	b.mu.Unlock()
	b.cookie(w, sessionCookie, sid, 43200)
	http.Redirect(w, r, b.path, http.StatusSeeOther)
}

// Recheck the authorization at the provider. Never trust a browser-supplied subject.
func (b *Bridge) check(ctx context.Context, s session) int {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, b.provider.UserInfoEndpoint(), nil)
	if err != nil {
		return 503
	}
	req.Header.Set("Authorization", "Bearer "+s.access)
	req.Header.Set("Accept", "application/json")
	res, err := b.client.Do(req)
	if err != nil {
		return 503
	}
	defer res.Body.Close()
	if res.StatusCode == 401 || res.StatusCode == 403 {
		return 401
	}
	var info struct {
		Sub string `json:"sub"`
	}
	if res.StatusCode != 200 || json.NewDecoder(res.Body).Decode(&info) != nil {
		return 503
	}
	if info.Sub != s.subject || len(info.Sub) > 256 || strings.ContainsAny(info.Sub, "\r\n") {
		return 401
	}
	return 204
}

func (b *Bridge) current(r *http.Request) (session, int) {
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		return session{}, 401
	}
	b.mu.Lock()
	s, ok := b.sessions[c.Value]
	b.mu.Unlock()
	if !ok || !time.Now().Before(s.expires) {
		return session{}, 401
	}
	return s, b.check(r.Context(), s)
}

func (b *Bridge) verify(w http.ResponseWriter, r *http.Request) {
	s, status := b.current(r)
	if status == 204 {
		w.Header().Set("X-Subject", s.subject)
	}
	w.WriteHeader(status)
}

func (b *Bridge) entry(w http.ResponseWriter, r *http.Request) {
	s, status := b.current(r)
	if status == 503 {
		http.Error(w, "身份服务暂不可用，请稍后重试", 503)
		return
	}
	if status == 401 && s.access == "" {
		b.start(w, r)
		return
	}
	if status == 204 && r.URL.Path == "/entry" {
		http.Redirect(w, r, b.path, 303)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = page.Execute(w, map[string]any{"Active": status == 204, "Base": b.path, "Account": b.account, "CSRF": s.csrf})
}

func (b *Bridge) logout(w http.ResponseWriter, r *http.Request) {
	if origin := r.Header.Get("Origin"); origin != "" && origin != "null" && origin != b.origin {
		http.Error(w, "origin mismatch", 403)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2048)
	csrf := r.PostFormValue("csrf")
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		http.Error(w, "session unavailable", 403)
		return
	}
	{
		b.mu.Lock()
		s, ok := b.sessions[c.Value]
		if !ok || s.csrf != csrf {
			b.mu.Unlock()
			http.Error(w, "invalid logout request", 403)
			return
		}
		delete(b.sessions, c.Value)
		b.mu.Unlock()
		if s.access != "" {
			form := url.Values{"token": {s.access}, "token_type_hint": {"access_token"}}
			req, _ := http.NewRequestWithContext(r.Context(), "POST", b.revoke, strings.NewReader(form.Encode()))
			req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
			req.SetBasicAuth(url.QueryEscape(b.config.ClientID), url.QueryEscape(b.config.ClientSecret))
			res, e := b.client.Do(req)
			if e == nil {
				res.Body.Close()
			}
			if e != nil || res.StatusCode != 200 {
				log.Print("access token revocation not confirmed")
			}
		}
	}
	b.cookie(w, sessionCookie, "", -1)
	if b.account != "" {
		http.Redirect(w, r, b.account, 303)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = page.Execute(w, map[string]any{"LoggedOut": true, "Base": b.path})
}

func (b *Bridge) sweep(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		var now time.Time
		select {
		case <-ctx.Done():
			return
		case now = <-ticker.C:
		}
		b.mu.Lock()
		for k, f := range b.flows {
			if !now.Before(f.expires) {
				delete(b.flows, k)
			}
		}
		for k, s := range b.sessions {
			if !now.Before(s.expires) {
				delete(b.sessions, k)
			}
		}
		b.mu.Unlock()
	}
}

// Subject checks the current grant against the issuer without exposing the token.
func (b *Bridge) Subject(r *http.Request) (string, int) {
	s, status := b.current(r)
	if status != 204 {
		return "", status
	}
	return s.subject, status
}

// Handler exposes browser routes. Only the loopback sidecar needs the verifier.
func (b *Bridge) Handler(internal bool) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /start", b.start)
	mux.HandleFunc("GET /entry", b.entry)
	mux.HandleFunc("GET /account", b.entry)
	mux.HandleFunc("GET /callback", b.callback)
	if internal {
		mux.HandleFunc("GET /verify", b.verify)
	}
	mux.HandleFunc("POST /logout", b.logout)
	mux.HandleFunc("GET /ready", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
		mux.ServeHTTP(w, r)
	})
}

var page = template.Must(template.New("account").Parse(`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>MochiDock · 账号与授权</title>
<style>*{box-sizing:border-box}body{min-height:100svh;display:grid;place-items:center;margin:0;background:linear-gradient(135deg,#fff3f5,#f6f3ff);color:#34293e;font:15px/1.65 system-ui}main{width:min(420px,92vw);padding:32px;border-radius:24px;background:white;box-shadow:0 15px 44px #5b294015}small{color:#b93760;font-weight:bold;letter-spacing:.12em}h1{font-size:24px}p{color:#73677f}a,button{display:block;text-align:center;border:none;font:inherit;font-weight:600;padding:11px 17px;margin-top:12px;width:100%;border-radius:13px;cursor:pointer;color:#a22f56;background:#fff1f5;text-decoration:none}.primary{background:#c43d66;color:white}</style>
<main><small>MOCHIDOCK</small>
{{if .Active}}<h1>账号与授权</h1><p>退出会撤销本次应用授权。其他应用和统一登录会话将保留。</p>
<a class="primary" href="{{.Base}}">返回应用</a>
<form method="post" action="{{.Base}}auth/logout"><input type="hidden" name="csrf" value="{{.CSRF}}"><button>退出此应用</button></form>
{{else}}<h1>{{if .LoggedOut}}已退出应用{{else}}此应用的授权已结束{{end}}</h1><p>如需继续使用，请重新授权。</p>
<a class="primary" href="{{.Base}}auth/start">使用统一登录</a>{{end}}
{{if .Account}}<a href="{{.Account}}">管理统一登录会话</a>{{end}}</main></html>`))
