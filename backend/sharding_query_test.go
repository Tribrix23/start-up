package main

import (
	"encoding/json"
	"testing"
)

func TestShardQueryScalars(t *testing.T) {
	a, err := queryScalar(json.RawMessage(`9007199254740993`))
	if err != nil {
		t.Fatal(err)
	}
	b, _ := queryScalar(json.RawMessage(`9007199254740992`))
	if equalQueryScalar(a, b) {
		t.Fatal("large numeric values rounded together")
	}
	x, _ := queryScalar(json.RawMessage(`1e2`))
	y, _ := queryScalar(json.RawMessage(`100.00`))
	if !equalQueryScalar(x, y) {
		t.Fatal("equivalent decimal values did not match")
	}
	for _, raw := range []string{`{}`, `[]`, `1e9999999`} {
		if _, err = queryScalar(json.RawMessage(raw)); err == nil {
			t.Fatal("unsupported query value accepted")
		}
	}
}
