package main

import (
	"golang.org/x/sys/windows"
)

func openBrowser(address string) error {
	target, err := windows.UTF16PtrFromString(address)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, nil, target, nil, nil, windows.SW_SHOWNORMAL)
}

func showError(message string) {
	title, _ := windows.UTF16PtrFromString("MochiDock")
	text, _ := windows.UTF16PtrFromString(message)
	_, _ = windows.MessageBox(0, text, title, windows.MB_ICONERROR)
}
