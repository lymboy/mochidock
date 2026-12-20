package main

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Restrict discovery to local bookmark stores, never profiles on other accounts.
// Directory labels deliberately avoid reading Local State or Preferences.
type browserLocation struct{ name, windows, mac, linux string }

var locations = []browserLocation{
	{"Chrome", "Google/Chrome/User Data", "Google/Chrome", "google-chrome"},
	{"Edge", "Microsoft/Edge/User Data", "Microsoft Edge", "microsoft-edge"},
	{"Brave", "BraveSoftware/Brave-Browser/User Data", "BraveSoftware/Brave-Browser", "BraveSoftware/Brave-Browser"},
	{"Vivaldi", "Vivaldi/User Data", "Vivaldi", "vivaldi"},
	{"Chromium", "Chromium/User Data", "Chromium", "chromium"},
}

type bookmarkSource struct {
	ID, Browser, Profile string
	root, file           string
}

var profileName = regexp.MustCompile(`^(Default|Profile [0-9]+)$`)

func discoverBookmarks() []bookmarkSource {
	sources := []bookmarkSource{}
	base, err := os.UserConfigDir()
	if runtime.GOOS == "windows" {
		base, err = os.Getenv("LOCALAPPDATA"), nil
	}
	if err != nil || !filepath.IsAbs(base) {
		return sources
	}
	for _, b := range locations {
		relative := b.linux
		switch runtime.GOOS {
		case "darwin":
			relative = b.mac
		case "windows":
			relative = b.windows
		}
		root := filepath.Join(base, relative)
		if info, err := os.Lstat(root); err != nil || !info.IsDir() {
			continue
		}
		entries, err := os.ReadDir(root)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if !e.IsDir() || !profileName.MatchString(e.Name()) {
				continue
			}
			profile := strings.Replace(e.Name(), "Profile ", "资料 ", 1)
			if profile == "Default" {
				profile = "默认资料"
			}
			for _, filename := range []string{"Bookmarks", "AccountBookmarks"} {
				dir := filepath.Join(root, e.Name())
				info, err := os.Lstat(filepath.Join(dir, filename))
				if err != nil || !info.Mode().IsRegular() || info.Size() == 0 {
					continue
				}
				label := profile
				if filename == "AccountBookmarks" {
					label += " · 账号书签"
				}
				sources = append(sources, bookmarkSource{b.name + ":" + e.Name() + ":" + filename, b.name, label, dir, filename})
			}
		}
	}
	return sources
}

// Only these fields cross the native bridge. In particular, never forward
// sync metadata, dates, checksums or internal browser identifiers.
type bookmarkNode struct {
	Name     string         `json:"name"`
	Type     string         `json:"type"`
	URL      string         `json:"url,omitempty"`
	Children []bookmarkNode `json:"children"`
}
type bookmarkTree struct {
	Roots map[string]bookmarkNode `json:"roots"`
}

func (s bookmarkSource) read() (*bookmarkTree, string) {
	const inaccessible = "无法读取这份书签，请重新检测或导入浏览器导出的 HTML。"
	const limit = 32 << 20
	dir, err := os.OpenRoot(s.root)
	if err != nil {
		return nil, inaccessible
	}
	defer dir.Close()
	info, err := dir.Lstat(s.file)
	if err != nil || !info.Mode().IsRegular() {
		return nil, inaccessible
	}
	if info.Size() > limit {
		return nil, "书签文件超过 32 MiB，请分批导入。"
	}
	f, err := dir.Open(s.file)
	if err != nil {
		return nil, inaccessible
	}
	defer f.Close()
	current, err := f.Stat()
	if err != nil || !current.Mode().IsRegular() || !os.SameFile(info, current) {
		return nil, inaccessible
	}
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || len(data) > limit {
		return nil, inaccessible
	}
	var tree bookmarkTree
	if json.Unmarshal(data, &tree) != nil || tree.Roots == nil {
		return nil, "无法识别这份书签，请改用浏览器导出的 HTML。"
	}
	return &tree, ""
}

type bookmarkReply struct {
	Sources []bookmarkSource
	Tree    *bookmarkTree
	Error   string
}

// Re-discover on selection. A request ID is matched against known sources,
// never interpreted as a path. The callback belongs to one WebView document.
func browserReply(window application.Window, callback, id string) {
	var reply bookmarkReply
	sources := discoverBookmarks()
	if id == "" {
		reply.Sources = sources
	} else {
		reply.Error = "书签来源已变化，请重新检测。"
		for _, s := range sources {
			if s.ID == id {
				reply.Tree, reply.Error = s.read()
				break
			}
		}
	}
	data, err := json.Marshal(reply)
	if err != nil {
		return
	}
	name, _ := json.Marshal(callback)
	window.ExecJS("window[" + string(name) + "]?.(" + string(data) + ")")
}
