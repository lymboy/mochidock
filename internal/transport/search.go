package transport

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/lymboy/mochidock/internal/storage"
)

func searchCollection(w http.ResponseWriter, r *http.Request, c storage.Collection) error {
	request := struct {
		storage.Scope
		Query string `json:"query"`
		Limit int    `json:"limit"`
	}{Limit: 20}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128<<10))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&request) != nil || decoder.Decode(new(any)) != io.EOF ||
		request.Limit < 1 || request.Limit > 100 || strings.TrimSpace(request.Query) == "" ||
		utf8.RuneCountInString(request.Query) > 128 || len(strings.Fields(request.Query)) > 12 {
		http.Error(w, "invalid search", http.StatusBadRequest)
		return nil
	}
	matches, err := c.Search(r.Context(), request.Query, request.Limit, request.Scope)
	return respond(w, matches, err)
}
