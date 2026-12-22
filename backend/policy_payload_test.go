package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPolicyDeletePayload(t *testing.T) {
	s := &server{}
	for _, body := range []string{`{}`, `{"name":"Policy"}`, `{"name":"Policy","revision":null}`, `{"name":"Policy","revision":-1}`, `{"name":"Policy","revision":1,"force":true}`, `{"name":"Policy","revision":1}{}`, `{"name":{},"revision":1}`, `{"name":"Policy","revision":"1"}`, `{"name":"Policy",`} {
		r := httptest.NewRequest("DELETE", "/api/clusters/"+id()+"/topology/policies/"+id(), strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.policyDelete(w, r, id())
		if w.Code != 400 {
			t.Fatalf("malformed payload accepted: %s (%d)", body, w.Code)
		}
	}
}
