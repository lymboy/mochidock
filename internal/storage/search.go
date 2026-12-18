package storage

import (
	"context"
	"encoding/json"
	"sync"

	"github.com/lymboy/mochidock/internal/catalog"
	"github.com/lymboy/mochidock/internal/search"
)

// Recheck the version vector in SQL, including creation time to distinguish
// delete/recreate. Only rebuild on a miss, even with multiple API replicas.
type revision struct {
	id      string
	version int
	created int64
}

type snapshot struct {
	owner     string
	revisions []revision
	entries   []search.Entry
	bytes     int
}

// Each store owns a small, bounded set of immutable snapshots. No locks are
// held during SQL or ranking. Concurrent rebuilds are safe to discard.
type indexCache struct {
	mu     sync.Mutex
	recent []*snapshot
}

func (cache *indexCache) get(owner string) *snapshot {
	cache.mu.Lock()
	defer cache.mu.Unlock()
	for i, index := range cache.recent {
		if index.owner == owner {
			cache.recent[0], cache.recent[i] = index, cache.recent[0]
			return index
		}
	}
	return nil
}

func (cache *indexCache) put(index *snapshot) {
	const budget = 16 << 20
	cache.mu.Lock()
	defer cache.mu.Unlock()
	next := make([]*snapshot, 0, 8)
	used := index.bytes
	if used <= budget {
		next = append(next, index)
	} else {
		used = 0
	}
	for _, old := range cache.recent {
		if old.owner != index.owner && used+old.bytes <= budget && len(next) < cap(next) {
			next = append(next, old)
			used += old.bytes
		}
	}
	cache.recent = next
}

func (c Collection) loadIndex(ctx context.Context) (*snapshot, error) {
	owner := ""
	if c.store.scoped {
		owner = c.args[0].(string)
	}
	cached := c.store.indexes.get(owner)
	query := func(body string) string {
		return c.store.bind("SELECT id,version,created" + body + " FROM " + c.table + " WHERE " + c.where + " ORDER BY created DESC,id")
	}
	if cached != nil {
		rows, err := c.store.db.QueryContext(ctx, query(""), c.args...)
		if err != nil {
			return nil, err
		}
		n := 0
		valid := true
		for rows.Next() {
			var v revision
			if err = rows.Scan(&v.id, &v.version, &v.created); err != nil {
				rows.Close()
				return nil, err
			}
			if n >= len(cached.revisions) || cached.revisions[n] != v {
				valid = false
				break
			}
			n++
		}
		if err = rows.Close(); err != nil {
			return nil, err
		}
		if err = rows.Err(); err != nil {
			return nil, err
		}
		if valid && n == len(cached.revisions) {
			return cached, nil
		}
	}
	rows, err := c.store.db.QueryContext(ctx, query(",body"), c.args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	index := &snapshot{owner: owner}
	for rows.Next() {
		var body []byte
		var v revision
		if err = rows.Scan(&v.id, &v.version, &v.created, &body); err != nil {
			return nil, err
		}
		var item catalog.Item
		if err = json.Unmarshal(body, &item); err != nil {
			return nil, err
		}
		entry := search.Index(item)
		index.entries = append(index.entries, entry)
		index.revisions = append(index.revisions, v)
		index.bytes += entry.Bytes() + 96
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	c.store.indexes.put(index)
	return index, nil
}

func (c Collection) Search(ctx context.Context, query string, limit int) (search.Results, error) {
	index, err := c.loadIndex(ctx)
	if err != nil {
		return search.Results{}, err
	}
	return search.Find(ctx, index.entries, query, limit, c.store.scoped)
}
