//go:build !windows

package main

import (
	"os/exec"
	"runtime"
)

func openBrowser(address string) error {
	tool := "xdg-open"
	if runtime.GOOS == "darwin" {
		tool = "open"
	}
	return exec.Command(tool, address).Run()
}
func showError(message string) {
	if runtime.GOOS == "darwin" {
		_ = exec.Command("osascript", "-e", `on run argv
 display alert "MochiDock" message (item 1 of argv) as critical
 end run`, message).Run()
		return
	}
	_ = exec.Command("zenity", "--error", "--no-markup", "--title=MochiDock", "--text", message).Run()
}
