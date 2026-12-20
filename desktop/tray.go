package main

import (
	"bytes"
	"context"
	"crypto/rand"
	_ "embed"
	"log"
	"path/filepath"
	"runtime"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed bunny.png
var trayPNG []byte

//go:embed mac-window.js
var macWindowScript string

type desktopShell struct {
	app   *application.App
	index []byte
}

func newShell(c config) *desktopShell {
	opts := application.Options{Name: "MochiDock", Description: "麻薯屋", Icon: trayPNG}
	shell := &desktopShell{}
	if c.webview {
		opts.Mac.ApplicationShouldTerminateAfterLastWindowClosed = true
		key := rand.Text()
		opts.RawMessageHandler = nativeHandler(key)
		index, _ := ui.ReadFile("dist/index.html")
		// Only the authenticated local page receives this per-launch capability.
		tag := []byte(`<script src="/desktop.js" data-key="` + key + `"></script></head>`)
		shell.index = bytes.Replace(index, []byte("</head>"), tag, 1)
	} else {
		opts.Mac.ActivationPolicy = application.ActivationPolicyAccessory
		opts.Windows.DisableQuitOnLastWindowClosed = true
		opts.Linux.DisableQuitOnLastWindowClosed = true
	}
	shell.app = application.New(opts)
	return shell
}

// The native event loop runs on the initial OS thread.
func (s *desktopShell) run(ctx context.Context, c config) error {
	app := s.app
	open := func(target string) {
		if err := openBrowser(target); err != nil {
			log.Print("Could not open the system browser or file manager")
		}
	}
	browse := func() { open(c.origin + "/") }
	show := browse
	if c.webview {
		options := application.WebviewWindowOptions{
			Title: "MochiDock · 麻薯屋", URL: c.origin + "/",
			Width: 1120, Height: 760, MinWidth: 360, MinHeight: 480, Hidden: !c.autoOpen,
		}
		if runtime.GOOS == "darwin" {
			// Keep native traffic lights, resizing and fullscreen. Inject only
			// into this WebView, including the login and account documents.
			options.Mac.TitleBar = application.MacTitleBarHiddenInsetUnified
			options.JS = macWindowScript
		}
		window := app.Window.NewWithOptions(options)
		show = func() { window.Show(); window.Focus() }
	} else if c.autoOpen {
		go browse()
	}
	tray := app.SystemTray.New()
	tray.SetIcon(trayPNG)
	tray.SetTooltip("MochiDock · 麻薯屋")
	menu := app.NewMenu()
	menu.Add("打开麻薯屋").OnClick(func(*application.Context) { show() })
	if c.webview {
		menu.Add("在浏览器中打开").OnClick(func(*application.Context) { browse() })
	}
	menu.Add("打开配置目录").OnClick(func(*application.Context) { open(filepath.Dir(c.file)) })
	menu.AddSeparator()
	menu.Add("退出麻薯屋").OnClick(func(*application.Context) { app.Quit() })
	tray.SetMenu(menu)
	if runtime.GOOS == "windows" {
		tray.OnClick(show)
	} else {
		tray.OnClick(tray.ShowMenu)
	}
	go func() { <-ctx.Done(); app.Quit() }()
	return app.Run()
}
