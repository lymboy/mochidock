package main

import (
	"context"
	"crypto/rand"
	_ "embed"
	"html/template"
	"net/http"
	"sync"
	"time"

	"github.com/lymboy/mochidock/internal/storage"
	"golang.org/x/crypto/bcrypt"
)

//go:embed login.html
var markup string
var accountPage = template.Must(template.New("account").Parse(markup))

const sessionCookie = "MochiLocal"

type localLogin struct {
	store    *storage.Store
	origin   string
	mu       sync.Mutex
	password []byte
	sessions map[string]time.Time
	failures int
	retry    time.Time
}

func hash(password string) ([]byte, error) { return bcrypt.GenerateFromPassword([]byte(password), 12) }
func newLocal(ctx context.Context, origin string, store *storage.Store) (*localLogin, error) {
	password, err := store.LocalPassword(ctx, func() ([]byte, error) { return hash("123456") })
	if err != nil {
		return nil, err
	}
	if _, err = bcrypt.Cost(password); err != nil {
		return nil, err
	}
	return &localLogin{store: store, password: password, origin: origin, sessions: make(map[string]time.Time)}, nil
}
func (l *localLogin) active(r *http.Request) bool {
	cookie, err := r.Cookie(sessionCookie)
	return err == nil && time.Now().Before(l.sessions[cookie.Value])
}
func (l *localLogin) current(r *http.Request) (string, int) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.active(r) {
		return "", 204
	}
	return "", 401
}

func render(w http.ResponseWriter, account bool, status int, message string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_ = accountPage.Execute(w, struct {
		Account bool
		Message string
	}{account, message})
}

func (l *localLogin) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /entry", func(w http.ResponseWriter, r *http.Request) {
		if _, status := l.current(r); status == 204 {
			http.Redirect(w, r, "/", 303)
			return
		}
		render(w, false, 200, "")
	})
	mux.HandleFunc("GET /account", func(w http.ResponseWriter, r *http.Request) {
		if _, status := l.current(r); status != 204 {
			http.Redirect(w, r, "/auth/entry", 303)
			return
		}
		render(w, true, 200, "")
	})
	mux.HandleFunc("POST /login", l.submit)
	mux.HandleFunc("POST /password", l.submit)
	mux.HandleFunc("POST /logout", l.submit)
	return mux
}
func (l *localLogin) submit(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Origin") != l.origin {
		http.Error(w, "invalid origin", 403)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	if r.ParseForm() != nil {
		http.Error(w, "invalid form", 400)
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	account := r.URL.Path != "/login"
	if account && !l.active(r) {
		http.Redirect(w, r, "/auth/entry", 303)
		return
	}
	cookie := &http.Cookie{Name: sessionCookie, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: -1}
	if r.URL.Path == "/logout" {
		old, _ := r.Cookie(sessionCookie)
		delete(l.sessions, old.Value)
		http.SetCookie(w, cookie)
		http.Redirect(w, r, "/auth/entry", 303)
		return
	}
	now := time.Now()
	if now.Before(l.retry) {
		render(w, account, 429, "尝试次数较多，请稍后再试。")
		return
	}
	password := r.PostForm.Get("password")
	if len(password) > 72 || bcrypt.CompareHashAndPassword(l.password, []byte(password)) != nil || (!account && r.PostForm.Get("username") != "admin") {
		l.failures++
		if l.failures >= 5 {
			l.retry = now.Add(time.Minute)
			l.failures = 0
		}
		render(w, account, 401, "账号或密码有误，请重试。")
		return
	}
	l.failures = 0
	if account {
		next := r.PostForm.Get("new")
		if len(next) < 8 || len(next) > 72 || next == password || next != r.PostForm.Get("confirm") {
			render(w, true, 400, "新密码需 8 至 72 字节，两次输入一致，且与当前密码不同。")
			return
		}
		digest, err := hash(next)
		if err != nil || l.store.ChangePassword(r.Context(), l.password, digest) != nil {
			render(w, true, 500, "保存失败，请重启应用后再试。")
			return
		}
		l.password = digest
		clear(l.sessions)
		http.SetCookie(w, cookie)
		render(w, false, 200, "密码已更新，请重新登录。")
		return
	}
	if old, err := r.Cookie(sessionCookie); err == nil {
		delete(l.sessions, old.Value)
	}
	for k, expiry := range l.sessions {
		if !now.Before(expiry) {
			delete(l.sessions, k)
		}
	}
	cookie.Value = rand.Text()
	cookie.MaxAge = 43200
	l.sessions[cookie.Value] = now.Add(12 * time.Hour)
	http.SetCookie(w, cookie)
	http.Redirect(w, r, "/", 303)
}
