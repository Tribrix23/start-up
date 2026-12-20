package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestServerURL(t *testing.T) {
	for _, u := range []string{"https://pollybase.example", "http://localhost:3000", "http://127.0.0.1:3000"} {
		if _, e := serverURL(u); e != nil {
			t.Fatal(e)
		}
	}
	for _, u := range []string{"http://remote.example", "https://user:secret@remote.example", "https://remote.example/path", "https://remote.example?key=secret", "javascript:alert(1)"} {
		if _, e := serverURL(u); e == nil {
			t.Fatal("accepted", u)
		}
	}
}
func TestClientSessionAndOrigin(t *testing.T) {
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") == "" {
			t.Error("missing origin")
		}
		if r.URL.Path == "/login" {
			http.SetCookie(w, &http.Cookie{Name: "session", Value: "test", Path: "/"})
			json.NewEncoder(w).Encode(map[string]bool{"ok": true})
			return
		}
		if c, e := r.Cookie("session"); e != nil || c.Value != "test" {
			t.Error("missing session")
		}
		json.NewEncoder(w).Encode(map[string]bool{"ok": true})
	}))
	defer s.Close()
	c := newClient(s.URL)
	if e := c.request("POST", "/login", map[string]string{}, nil); e != nil {
		t.Fatal(e)
	}
	var out map[string]bool
	if e := c.request("GET", "/clusters", nil, &out); e != nil || !out["ok"] {
		t.Fatal(e)
	}
}
