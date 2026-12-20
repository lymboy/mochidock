// Package search ranks saved content without network access or a sidecar.
package search

import (
	"context"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/lymboy/mochidock/internal/catalog"
)

type Action struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type Match struct {
	ID       string `json:"id"`
	Version  int    `json:"version"`
	Title    string `json:"title"`
	Field    string `json:"field"`
	Snippet  string `json:"snippet"`
	Document *int   `json:"document,omitempty"`
	score    int
}

type Results struct {
	Actions []Action `json:"actions"`
	Matches []Match  `json:"matches"`
	Total   int      `json:"total"`
}

type field struct {
	name, raw, folded string
	weight            int
	document          *int
}

type Entry struct {
	Workspace string
	Path      []string
	id, title string
	version   int
	fields    []field
}

func fold(s string) string {
	return strings.Map(func(r rune) rune {
		if r >= '！' && r <= '～' {
			r -= 0xfee0
		}
		return unicode.ToLower(r)
	}, s)
}

func (e *Entry) add(name, raw string, weight int, doc *int) {
	if raw != "" {
		e.fields = append(e.fields, field{name, raw, fold(raw), weight, doc})
	}
}

func Index(i catalog.Item) Entry {
	e := Entry{Workspace: i.Workspace(), Path: i.Path(), id: i.ID, title: i.Name, version: i.Version}
	e.add("名称", i.Name, 10, nil)
	for n, d := range i.Docs {
		e.add("文档标题", d.Label, 9, &n)
		e.add("文档正文", d.Body, 6, &n)
		e.add("文档网址", d.URL, 2, &n)
	}
	e.add("分组", strings.Join(e.Path, " / "), 7, nil)
	for _, t := range i.Tags {
		e.add("标签", t, 8, nil)
	}
	e.add("描述", i.Description, 5, nil)
	e.add("笔记", i.Notes, 6, nil)
	for _, l := range i.Links {
		e.add("环境", l.Label, 7, nil)
		e.add("网址", l.URL, 2, nil)
	}
	return e
}

func (e Entry) Bytes() int {
	size := len(e.id) + len(e.title) + 128 + cap(e.fields)*72
	for _, f := range e.fields {
		size += len(f.raw) + len(f.folded)
	}
	return size
}

// Prefer literal matches. A relaxed match permits up to three intervening
// characters in total. Bound the number of partial matches per character.
func locate(s, term string) (int, int) {
	if offset := strings.Index(s, term); offset >= 0 {
		if s == term {
			return 60, 0
		}
		if offset == 0 {
			return 45, 0
		}
		return 30, offset
	}
	if utf8.RuneCountInString(term) < 2 {
		return 0, 0
	}
	first, _ := utf8.DecodeRuneInString(term)
	for start, r := range s {
		if r != first {
			continue
		}
		gap, remaining := 0, term
		for _, ch := range s[start:] {
			want, size := utf8.DecodeRuneInString(remaining)
			if ch == want {
				remaining = remaining[size:]
				if remaining == "" {
					return 10 - gap, start
				}
			} else {
				gap++
				if gap > 3 {
					break
				}
			}
		}
	}
	return 0, 0
}

func excerpt(f field, offset int) string {
	pos := utf8.RuneCountInString(f.folded[:offset])
	s := f.raw
	for range max(pos-18, 0) {
		_, n := utf8.DecodeRuneInString(s)
		s = s[n:]
	}
	prefix := ""
	if pos > 18 {
		prefix = "…"
	}
	count := 0
	for n := range s {
		if count == 84 {
			return prefix + s[:n] + "…"
		}
		count++
	}
	return prefix + s
}

func (e Entry) rank(terms []string) (Match, bool) {
	hit := Match{ID: e.id, Version: e.version, Title: e.title}
	var best field
	top, at := 0, 0
	for _, term := range terms {
		score := 0
		var winner field
		position := 0
		for _, f := range e.fields {
			quality, offset := locate(f.folded, term)
			if quality == 0 {
				continue
			}
			weight := quality + f.weight
			if weight > score {
				score, winner, position = weight, f, offset
			}
		}
		if score == 0 {
			return Match{}, false
		}
		hit.score += score
		// Keep navigation on the matching document when another term
		// names its group. This does not change the resource ranking.
		if winner.document != nil {
			score += 100
		}
		if score > top {
			top, best, at = score, winner, position
		}
	}
	hit.Field, hit.Document, hit.Snippet = best.name, best.document, excerpt(best, at)
	return hit, true
}

var commands = []struct{ id, title, aliases string }{
	{"settings", "用户设置", "/settings 个人偏好 账号设置 外观 主题 布局"},
	{"create", "添加资源", "/new 新建 新增 服务 书签 文档"},
	{"favorites", "我的收藏", "/favorites 星标 收藏夹"},
	{"theme", "切换主题", "/theme 深色 浅色 暗色 夜间模式"},
	{"grid", "方块视图", "/grid 卡片 布局"},
	{"tiles", "平铺视图", "/tiles 布局"},
	{"list", "列表视图", "/list 布局"},
	{"export", "导入与导出", "/export /import 备份 数据 下载 JSON HTML 书签 导出 JSON"},
	{"account", "账号与退出", "/account 注销 登录"},
}

func Find(ctx context.Context, entries []Entry, query string, limit int, external bool) (Results, error) {
	terms := strings.Fields(fold(query))
	result := Results{Actions: []Action{}, Matches: []Match{}}
	for _, cmd := range commands {
		if cmd.id == "account" && !external {
			continue
		}
		e := Entry{}
		e.add("", cmd.title, 10, nil)
		e.add("", cmd.aliases, 1, nil)
		if _, ok := e.rank(terms); ok {
			result.Actions = append(result.Actions, Action{cmd.id, cmd.title})
		}
	}
	for _, e := range entries {
		if err := ctx.Err(); err != nil {
			return Results{}, err
		}
		if hit, ok := e.rank(terms); ok {
			result.Matches = append(result.Matches, hit)
		}
	}
	sort.SliceStable(result.Matches, func(i, j int) bool { return result.Matches[i].score > result.Matches[j].score })
	result.Total = len(result.Matches)
	result.Matches = result.Matches[:min(limit, result.Total)]
	return result, nil
}
