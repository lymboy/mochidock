package metadata

import (
	"context"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"golang.org/x/net/html"
)

// A challenge served with HTTP 200 must never become a page title or model input.
var challenge = regexp.MustCompile(`(?i)^(验证码|安全验证|人机验证|captcha|just a moment|verify you are human|attention required)($|[\s_.…!！|｜:：-])`)

type profile struct {
	page  source
	icon  string
	about string
}

// Reviewed homepage metadata for sites that intermittently serve verification
// pages. Match the original host and root path only, never a redirected URL,
// user space, video, article, or a lookalike subdomain.
func homepage(u *url.URL) (profile, bool) {
	if u.Port() != "" || (u.Path != "" && u.Path != "/") {
		return profile{}, false
	}
	switch strings.ToLower(u.Hostname()) {
	case "bilibili.com", "www.bilibili.com":
		// Homepage title and public descriptions from the site's About pages:
		// https://www.bilibili.com/blackboard/aboutUs.html
		// https://www.bilibili.com/html/aboutUs.html
		return profile{
			page: source{
				Title:   "哔哩哔哩 (゜-゜)つロ 干杯~-bilibili",
				Summary: "哔哩哔哩（B站）是一个视频创作与分享社区，涵盖动画、游戏、音乐、知识、生活和直播等内容。",
				Excerpt: "观众可以按兴趣浏览视频，通过随播放进度出现的弹幕参与讨论，也可以收藏视频、关注喜欢的创作者。创作者可以投稿并与观众互动。",
			},
			icon:  "https://www.bilibili.com/favicon.ico",
			about: "https://www.bilibili.com/html/aboutUs.html",
		}, true
	}
	return profile{}, false
}

// Read the publisher's public About page, not the verification document. Only
// use the site's own title and article paragraphs. Keep the reviewed profile
// when the publisher changes its markup or the second request times out.
func (s *Service) about(ctx context.Context, fallback profile) source {
	ctx, cancel := context.WithTimeout(ctx, 1800*time.Millisecond)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fallback.about, nil)
	if err != nil {
		return fallback.page
	}
	res, err := s.client.Do(req)
	if err != nil {
		return fallback.page
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK || res.Request.URL.String() != fallback.about ||
		!strings.Contains(res.Header.Get("Content-Type"), "text/html") {
		return fallback.page
	}
	doc, err := html.Parse(io.LimitReader(res.Body, 128<<10))
	if err != nil {
		return fallback.page
	}
	var title string
	var paragraphs []string
	for node := range doc.Descendants() {
		if node.Type != html.ElementNode {
			continue
		}
		if node.Data == "title" && node.FirstChild != nil {
			title = clean(strings.TrimPrefix(node.FirstChild.Data, "关于我们 - "), 160)
		}
		if node.Data != "p" || node.Parent == nil || node.FirstChild == nil || node.FirstChild.Type != html.TextNode {
			continue
		}
		for _, attr := range node.Parent.Attr {
			if attr.Key == "class" && attr.Val == "article" {
				paragraphs = append(paragraphs, node.FirstChild.Data)
			}
		}
	}
	if title == "" || restricted.MatchString(title) || challenge.MatchString(title) || len(paragraphs) == 0 {
		return fallback.page
	}
	return source{Title: title, Summary: fallback.page.Summary, Excerpt: clean(strings.Join(paragraphs, " "), 600)}
}
