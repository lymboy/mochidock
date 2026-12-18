package transport

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/lymboy/mochidock/internal/catalog"
	"github.com/lymboy/mochidock/internal/storage"
)

type operation func(http.ResponseWriter, *http.Request, storage.Collection) error

func respond(w http.ResponseWriter, value any, err error) error {
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json")
	return json.NewEncoder(w).Encode(value)
}
func list(w http.ResponseWriter, r *http.Request, c storage.Collection) error {
	items, err := c.List(r.Context())
	return respond(w, items, err)
}
func save(w http.ResponseWriter, r *http.Request, c storage.Collection) error {
	var item catalog.Item
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if decoder.Decode(&item) != nil || decoder.Decode(new(any)) != io.EOF || item.Version < 0 || item.Version >= 2147483647 || !item.Valid() {
		http.Error(w, "invalid resource", 400)
		return nil
	}
	saved, err := c.Save(r.Context(), item)
	return respond(w, saved, err)
}
func remove(w http.ResponseWriter, r *http.Request, c storage.Collection) error {
	v, err := strconv.Atoi(r.PathValue("version"))
	if err != nil || v < 1 {
		http.Error(w, "invalid version", 400)
		return nil
	}
	return respond(w, true, c.Delete(r.Context(), r.PathValue("id"), v))
}
func result(w http.ResponseWriter, err error) {
	switch {
	case err == nil:
		return
	case errors.Is(err, storage.ErrConflict):
		http.Error(w, "reload required", 409)
	default:
		http.Error(w, "storage unavailable", 500)
	}
}
