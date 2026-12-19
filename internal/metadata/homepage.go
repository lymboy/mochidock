package metadata

import (
	"net/url"
	"regexp"
	"strings"

	"golang.org/x/net/publicsuffix"
)

// A challenge served with HTTP 200 must never become a page title or model input.
var challenge = regexp.MustCompile(`(?i)^(验证码|安全验证|人机验证|captcha|just a moment|verify you are human|attention required)($|[\s_.…!！|｜:：-])`)

// A verified public homepage can still be recognizable without any HTML.
// Never send paths, private suffixes, tenant subdomains, or our own domain.
func homepageDomain(u *url.URL, self string) string {
	if !publicPage(u) || u.Port() != "" || (u.Path != "" && u.Path != "/") {
		return ""
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	_, icann := publicsuffix.PublicSuffix(host)
	root, err := publicsuffix.EffectiveTLDPlusOne(host)
	if err != nil || !icann || (host != root && host != "www."+root) || sensitive.MatchString(root) {
		return ""
	}
	self = strings.ToLower(strings.TrimSuffix(self, "."))
	if self == root || strings.HasSuffix(self, "."+root) {
		return ""
	}
	return root
}
