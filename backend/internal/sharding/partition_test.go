package sharding

import "testing"

func TestPartitionStrategies(t *testing.T) {
	hash := PartitionConfig{Strategy: "hash"}
	want, _ := BucketForKey("seed", 256, []byte("tenant-17"))
	if got, err := hash.Bucket("seed", 256, "tenant-17"); err != nil || got != want {
		t.Fatalf("legacy hash changed: %d %v", got, err)
	}
	whitespace, _ := BucketForKey("seed", 256, []byte(" "))
	if got, err := hash.Bucket("seed", 256, " "); err != nil || got != whitespace {
		t.Fatal("legacy whitespace key changed", got, err)
	}
	ranges := PartitionConfig{Strategy: "range", Boundaries: []string{"0", "100", "9007199254740993"}}
	for _, tc := range []struct {
		key  string
		want int
	}{{"-1", 0}, {"0", 1}, {"99.999", 1}, {"100", 2}, {"9007199254740992", 2}, {"9007199254740993", 3}} {
		if got, err := ranges.Bucket("seed", 256, tc.key); err != nil || got != tc.want {
			t.Errorf("range %s: %d %v", tc.key, got, err)
		}
	}
	for _, key := range []string{"NaN", "1/2", "1e9", "text", ""} {
		if _, err := ranges.Bucket("seed", 256, key); err == nil {
			t.Errorf("accepted range key %q", key)
		}
	}
	for _, bounds := range [][]string{{}, {"2", "1"}, {"1", "1.0"}, {"NaN"}} {
		if (PartitionConfig{Strategy: "range", Boundaries: bounds}).Validate() == nil {
			t.Errorf("accepted bounds %v", bounds)
		}
	}
	for _, interval := range []string{"day", "month"} {
		p := PartitionConfig{Strategy: "time", Interval: interval}
		a, err := p.Bucket("seed", 256, "2026-12-22T00:30:00Z")
		b, other := p.Bucket("seed", 256, "2026-12-21T19:30:00-05:00")
		if err != nil || other != nil || a != b {
			t.Fatalf("UTC normalization failed: %d %d %v %v", a, b, err, other)
		}
		date, _ := p.Bucket("seed", 256, "2026-12-22")
		if date != a {
			t.Fatal("date and timestamp disagreed")
		}
		normalized := "time:day:2026-12-22"
		if interval == "month" {
			normalized = "time:month:2026-12"
			sameMonth, _ := p.Bucket("seed", 256, "2026-12-01")
			if sameMonth != a {
				t.Fatal("same month split across buckets")
			}
		}
		expected, _ := BucketForKey("seed", 256, []byte(normalized))
		if a != expected {
			t.Fatal("incorrect time interval normalization")
		}
		if _, err := p.Bucket("seed", 256, "invalid"); err == nil {
			t.Fatal("accepted invalid date")
		}
	}
	if (PartitionConfig{Strategy: "time", Interval: "year"}).Validate() == nil {
		t.Fatal("accepted invalid interval")
	}
}
