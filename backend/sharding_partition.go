package main

import (
	"encoding/json"
	"pollybase/backend/internal/sharding"
	"strings"
)

func policyPartition(settings *topologyPolicySettings) sharding.PartitionConfig {
	p := sharding.PartitionConfig{Strategy: "hash"}
	if settings == nil {
		return p
	}
	p.Strategy = settings.Strategy
	p.Interval = settings.TimeInterval
	if settings.RangeBoundaries != "" {
		for _, boundary := range strings.Split(settings.RangeBoundaries, ",") {
			p.Boundaries = append(p.Boundaries, strings.TrimSpace(boundary))
		}
	}
	return p
}

func samePartition(a, b sharding.PartitionConfig) bool {
	x, _ := json.Marshal(a)
	y, _ := json.Marshal(b)
	return string(x) == string(y)
}
