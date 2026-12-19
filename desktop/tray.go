package main

import (
	"context"
	_ "embed"
	"path/filepath"
	"runtime"

	"fyne.io/systray"
)

//go:embed bunny.png
var trayPNG []byte

//go:embed bunny.ico
var trayICO []byte

// Cocoa and the Windows message loop must run on the initial OS thread.
func tray(ctx context.Context, c config) {
	systray.Run(func() {
		icon := trayPNG
		if runtime.GOOS == "windows" {
			icon = trayICO
		}
		systray.SetIcon(icon)
		systray.SetTooltip("MochiDock · 麻薯屋")
		open := systray.AddMenuItem("打开麻薯屋", "MochiDock")
		folder := systray.AddMenuItem("打开配置目录", filepath.Dir(c.file))
		systray.AddSeparator()
		quit := systray.AddMenuItem("退出麻薯屋", "Quit MochiDock")
		go func() {
			for {
				select {
				case <-ctx.Done():
					systray.Quit()
					return
				case <-quit.ClickedCh:
					systray.Quit()
					return
				case <-open.ClickedCh:
					_ = openBrowser(c.origin + "/")
				case <-folder.ClickedCh:
					_ = openBrowser(filepath.Dir(c.file))
				}
			}
		}()
	}, nil)
}
