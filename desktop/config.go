package main

import (
	"bytes"
	_ "embed"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/magiconair/properties"
)

//go:embed application.properties
var defaults []byte

type config struct {
	file, address, origin, mode, driver, dsn string
	autoOpen, webview                        bool
	concurrency                              int
	values                                   map[string]string
}

func load(filename string) (config, error) {
	var c config
	if filename == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return c, err
		}
		filename = filepath.Join(home, ".mochidock", "application.properties")
	}
	path, err := filepath.Abs(filename)
	if err != nil {
		return c, err
	}
	c.file = path
	dir := filepath.Dir(path)
	if err = os.MkdirAll(dir, 0700); err != nil {
		return c, err
	}
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err == nil {
		_, err = f.Write(defaults)
		closeErr := f.Close()
		if err != nil {
			return c, err
		}
		if closeErr != nil {
			return c, closeErr
		}
	} else if !errors.Is(err, os.ErrExist) {
		return c, err
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return c, err
	}
	loader := properties.Loader{Encoding: properties.UTF8, DisableExpansion: true}
	props, err := loader.LoadBytes(bytes.TrimPrefix(raw, []byte{0xef, 0xbb, 0xbf}))
	if err != nil {
		return c, errors.New("invalid UTF-8 properties file")
	}
	c.values = map[string]string{}
	for _, key := range []string{"server.port", "desktop.mode", "browser.open", "auth.mode", "db.driver", "db.dsn", "oidc.issuer", "oidc.client.id", "oidc.client.secret", "account.url", "preview.concurrency", "guide.url", "guide.key"} {
		value := props.GetString(key, "")
		name := strings.ReplaceAll(strings.ToUpper(key), ".", "_")
		if override, ok := os.LookupEnv(name); ok {
			value = override
		}
		c.values[name] = value
	}
	for _, key := range props.Keys() {
		name := strings.ReplaceAll(strings.ToUpper(key), ".", "_")
		if _, ok := c.values[name]; !ok || key != strings.ReplaceAll(strings.ToLower(name), "_", ".") {
			return c, fmt.Errorf("unknown property %q", key)
		}
	}
	port, err := strconv.Atoi(c.values["SERVER_PORT"])
	if err != nil || port < 1 || port > 65535 {
		return c, errors.New("server.port must be 1 to 65535")
	}
	c.address = net.JoinHostPort("127.0.0.1", strconv.Itoa(port))
	c.origin = "http://" + c.address
	c.values["APP_URL"] = c.origin + "/"
	c.autoOpen, err = strconv.ParseBool(c.values["BROWSER_OPEN"])
	if err != nil {
		return c, errors.New("browser.open must be true or false")
	}
	c.concurrency, err = strconv.Atoi(c.values["PREVIEW_CONCURRENCY"])
	if err != nil || c.concurrency < 1 || c.concurrency > 32 {
		return c, errors.New("preview.concurrency must be 1 to 32")
	}
	c.mode = c.values["AUTH_MODE"]
	switch c.values["DESKTOP_MODE"] {
	case "", "webview":
		// Keep the identity provider and its SSO cookies in the system browser.
		c.webview = c.mode == "local"
	case "browser":
	default:
		return c, errors.New("desktop.mode must be webview or browser")
	}
	switch c.mode {
	case "local":
		for _, key := range []string{"OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "ACCOUNT_URL"} {
			if c.values[key] != "" {
				return c, errors.New("OIDC settings require auth.mode=oidc")
			}
		}
	case "oidc":
	default:
		return c, errors.New("auth.mode must be local or oidc")
	}
	c.driver, c.dsn = c.values["DB_DRIVER"], c.values["DB_DSN"]
	if c.driver == "sqlite3" {
		if c.dsn != "" {
			return c, errors.New("SQLite uses mochi.db beside the config file; omit db.dsn")
		}
		file := filepath.ToSlash(filepath.Join(dir, "mochi.db"))
		if !strings.HasPrefix(file, "/") {
			file = "/" + file
		}
		u := url.URL{Scheme: "file", Path: file, RawQuery: "_busy_timeout=5000&_journal_mode=WAL"}
		c.dsn = u.String()
	}
	return c, nil
}
