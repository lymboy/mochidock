package catalog

import (
	"net/url"
	"regexp"
	"strings"
)

type Link struct{ Label, URL string }
type Document struct {
	Link
	Body string `json:",omitempty"`
}

type Item struct {
	Space                                     string   `json:",omitempty"`
	Parents                                   []string `json:",omitempty"`
	ID, Name, Description, Group, Logo, Notes string
	Tags                                      []string
	Links                                     []Link
	Docs                                      []Document
	Star                                      bool
	Version                                   int
}

func ValidURL(s string) bool {
	u, e := url.Parse(s)
	return e == nil && u.Hostname() != "" && u.User == nil && (u.Scheme == "https" || u.Scheme == "http") && !strings.ContainsAny(s, "\\\r\n\t")
}

var uuid = regexp.MustCompile("^[a-f0-9-]{36}$")
var image = regexp.MustCompile("^data:image/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$")

func (i Item) Valid() bool {
	if len(i.Parents) > 0 && (i.Group == "" || !ValidPath(i.Path())) {
		return false
	}
	if !uuid.MatchString(i.ID) || strings.TrimSpace(i.Name) == "" || len(i.Links) == 0 || i.Tags == nil || i.Docs == nil {
		return false
	}
	if i.Logo != "" && !ValidURL(i.Logo) && !image.MatchString(i.Logo) {
		return false
	}
	for _, l := range i.Links {
		if !ValidURL(l.URL) || strings.TrimSpace(l.Label) == "" {
			return false
		}
	}
	for _, d := range i.Docs {
		if !ValidURL(d.URL) || strings.TrimSpace(d.Label) == "" {
			return false
		}
	}
	return true
}
