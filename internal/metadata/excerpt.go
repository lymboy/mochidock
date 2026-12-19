package metadata

import (
	"net/url"
	"regexp"
	"strings"

	"golang.org/x/net/html"
)

var (
	restricted = regexp.MustCompile(`(?i)(^|[/ ._:-])(login|log[- ]?in|sign[- ]?in|auth|oauth2?|sso|account|verify|captcha|token|reset|invite|private|internal|just a moment|access denied|forbidden|403|404|502|localhost|local|lan|corp)([/ ._:?|,-]|$)|登录|登入|验证码|安全验证|人机验证|访问受限|拒绝访问`)
	sensitive  = regexp.MustCompile(`(?i)https?://\S+|www\.\S+|\S+@\S+|[\w.-]+\.(local|lan|internal|corp)\b|\b(\d{1,3}\.){3}\d{1,3}\b|\d{7,}|[a-z0-9_-]{24,}|(password|secret|token|api[-_ ]?key|密码|密钥)\s*[:=：]\s*\S+`)
)

func publicPage(u *url.URL) bool {
	return u.Scheme == "https" && u.RawQuery == "" && !u.ForceQuery && !restricted.MatchString(u.Hostname()+u.Path) && !sensitive.MatchString(u.Path)
}

func clean(raw string, limit int) string {
	v := sensitive.ReplaceAllString(strings.Join(strings.Fields(raw), " "), " ")
	r := []rune(v)
	if len(r) > limit {
		r = r[:limit]
	}
	return strings.TrimSpace(string(r))
}

// Read only prose and headings. Do not include attributes, form values or scripts.
func extract(z *html.Tokenizer, title, summary string) (source, bool) {
	if restricted.MatchString(title) {
		return source{}, false
	}
	var buf strings.Builder
	var block string
	var skip string
	for {
		switch z.Next() {
		case html.ErrorToken:
			page := source{clean(title, 200), clean(summary, 600), clean(buf.String(), 2400)}
			return page, page.Title != "" && len(page.Summary)+len(page.Excerpt) >= 50
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			if t.Data == "input" {
				for _, a := range t.Attr {
					if a.Key == "type" && strings.EqualFold(a.Val, "password") {
						return source{}, false
					}
				}
			}
			if skip != "" {
				continue
			}
			switch t.Data {
			case "script", "style", "noscript", "template", "svg", "nav", "footer", "form", "textarea":
				skip = t.Data
			case "p", "h1", "h2", "h3", "li", "blockquote", "dd", "dt":
				block = t.Data
			}
		case html.EndTagToken:
			name, _ := z.TagName()
			if string(name) == skip {
				skip = ""
			}
			if string(name) == block {
				block = ""
			}
		case html.TextToken:
			if skip == "" && block != "" && buf.Len() < 12000 {
				buf.Write(z.Text())
				buf.WriteByte(' ')
			}
		}
	}
}
