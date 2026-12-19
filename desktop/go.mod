module github.com/lymboy/mochidock/desktop

go 1.26.10

require (
	fyne.io/systray v1.12.2
	github.com/lymboy/mochidock v0.0.0
	github.com/lymboy/mochidock/deploy/oidc v0.0.0
	github.com/magiconair/properties v1.8.10
	golang.org/x/crypto v0.53.0
	golang.org/x/sys v0.46.0
)

require (
	filippo.io/edwards25519 v1.1.0 // indirect
	github.com/coreos/go-oidc/v3 v3.22.0 // indirect
	github.com/go-jose/go-jose/v4 v4.1.8 // indirect
	github.com/go-sql-driver/mysql v1.9.3 // indirect
	github.com/godbus/dbus/v5 v5.1.0 // indirect
	github.com/lib/pq v1.10.9 // indirect
	github.com/mattn/go-sqlite3 v1.14.32 // indirect
	golang.org/x/net v0.55.0 // indirect
	golang.org/x/oauth2 v0.37.0 // indirect
)

replace github.com/lymboy/mochidock => ..

replace github.com/lymboy/mochidock/deploy/oidc => ../deploy/oidc
