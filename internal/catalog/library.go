package catalog

import (
	"strings"
	"unicode/utf8"
)

const DefaultSpace = "default"

type Space struct {
	ID, Name string
	Archived bool
	Folders  [][]string
}

// Group remains the leaf, so existing collections require no row rewrite.
func (i Item) Workspace() string {
	if i.Space == "" {
		return DefaultSpace
	}
	return i.Space
}
func (i Item) Path() []string {
	if i.Group == "" {
		return nil
	}
	return append(append([]string{}, i.Parents...), i.Group)
}
func ValidPath(path []string) bool {
	if len(path) > 48 {
		return false
	}
	for _, part := range path {
		if strings.TrimSpace(part) == "" || utf8.RuneCountInString(part) > 512 || strings.ContainsRune(part, 0) {
			return false
		}
	}
	return true
}
func ValidSpaces(spaces []Space) bool {
	ids, names := map[string]bool{}, map[string]bool{}
	active := false
	for _, s := range spaces {
		name := strings.ToLower(strings.TrimSpace(s.Name))
		if (s.ID != DefaultSpace && !uuid.MatchString(s.ID)) || ids[s.ID] || name == "" || names[name] || utf8.RuneCountInString(name) > 120 || s.Folders == nil {
			return false
		}
		ids[s.ID], names[name] = true, true
		active = active || !s.Archived
		for _, path := range s.Folders {
			if len(path) == 0 || !ValidPath(path) {
				return false
			}
		}
	}
	return ids[DefaultSpace] && active
}
