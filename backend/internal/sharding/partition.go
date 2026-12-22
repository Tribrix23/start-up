package sharding

import (
	"errors"
	"math/big"
	"regexp"
	"time"
)

// PartitionConfig is stored with the collection and never changed after activation.
// Bucket ownership remains independent, so existing migration and replication apply.
type PartitionConfig struct {
	Strategy   string   `json:"strategy"`
	Boundaries []string `json:"boundaries,omitempty"`
	Interval   string   `json:"interval,omitempty"`
}

var decimalPartition = regexp.MustCompile(`^-?(0|[1-9][0-9]*)(\.[0-9]+)?$`)

func partitionNumber(value string) (*big.Rat, bool) {
	if len(value) > 128 || !decimalPartition.MatchString(value) {
		return nil, false
	}
	return new(big.Rat).SetString(value)
}

func (p PartitionConfig) Validate() error {
	switch p.Strategy {
	case "hash":
		if len(p.Boundaries) == 0 && p.Interval == "" {
			return nil
		}
	case "range":
		if len(p.Boundaries) < 1 || len(p.Boundaries) > 128 || p.Interval != "" {
			break
		}
		var previous *big.Rat
		for _, boundary := range p.Boundaries {
			number, ok := partitionNumber(boundary)
			if !ok || previous != nil && previous.Cmp(number) >= 0 {
				return errors.New("range partition boundaries must be strictly increasing decimal numbers")
			}
			previous = number
		}
		return nil
	case "time":
		if len(p.Boundaries) == 0 && (p.Interval == "day" || p.Interval == "month") {
			return nil
		}
	}
	return errors.New("invalid partition strategy settings")
}

func (p PartitionConfig) Bucket(seed string, count int, key string) (int, error) {
	if err := p.Validate(); err != nil {
		return 0, err
	}
	switch p.Strategy {
	case "range":
		if !validBuckets(count) || len(p.Boundaries) >= count {
			return 0, errors.New("too many range partitions for the collection")
		}
		value, ok := partitionNumber(key)
		if !ok {
			return 0, errors.New("range partition key must be a decimal number")
		}
		for index, boundary := range p.Boundaries {
			limit, _ := partitionNumber(boundary)
			if value.Cmp(limit) < 0 {
				return index, nil
			}
		}
		return len(p.Boundaries), nil
	case "time":
		var timestamp time.Time
		var err error
		if len(key) == 10 {
			timestamp, err = time.Parse("2006-01-02", key)
		} else {
			timestamp, err = time.Parse(time.RFC3339Nano, key)
		}
		if err != nil {
			return 0, errors.New("time partition key must be an ISO date or RFC3339 timestamp")
		}
		layout := "2006-01-02"
		if p.Interval == "month" {
			layout = "2006-01"
		}
		// UTC normalization makes equivalent timestamps route identically.
		key = "time:" + p.Interval + ":" + timestamp.UTC().Format(layout)
	}
	if key == "" {
		return 0, errors.New("partition key must not be empty")
	}
	return BucketForKey(seed, count, []byte(key))
}
