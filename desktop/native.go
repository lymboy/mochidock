package main

import (
	_ "embed"
	"encoding/json"
	"net/url"
	"os"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed desktop.js
var nativeScript []byte

// WebKit and WebView2 expose different frame metadata. Require the random
// capability even on platforms where the frame origin is not available.
func nativeHandler(key string) func(application.Window, string, *application.OriginInfo) {
	return func(window application.Window, message string, _ *application.OriginInfo) {
		var req struct{ Key, Action, Value string }
		if json.Unmarshal([]byte(message), &req) != nil || req.Key != key {
			return
		}
		switch req.Action {
		case "open":
			u, err := url.Parse(req.Value)
			if err != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "https" && u.Scheme != "http") {
				return
			}
			if openBrowser(u.String()) != nil {
				showError("无法打开链接，请复制网址后在浏览器打开。")
			}
		case "export":
			if !strings.HasPrefix(req.Value, "[") || !json.Valid([]byte(req.Value)) {
				return
			}
			go saveJSON(window, req.Value)
		}
	}
}

// The renderer cannot choose a filesystem path or overwrite an existing file.
func saveJSON(window application.Window, data string) {
	name, err := application.Get().Dialog.SaveFile().AttachToWindow(window).
		SetFilename("mochidock.json").AddFilter("JSON", "*.json").PromptForSingleSelection()
	if err != nil {
		showError("无法打开保存对话框。")
		return
	}
	if name == "" {
		return
	}
	if !strings.HasSuffix(strings.ToLower(name), ".json") {
		name += ".json"
	}
	file, err := os.OpenFile(name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		showError("无法创建文件，请选择未占用的文件名和可写目录。")
		return
	}
	_, err = file.WriteString(data)
	if closeErr := file.Close(); err != nil || closeErr != nil {
		showError("导出未完成，请检查可用磁盘空间。")
	}
}
