export const blueprints = [
  { slug: "multi-provider-ha", name: "Multi-Provider HA", description: "Primary writer with two cross-provider read mirrors.", topology: "Mirrored", defaultName: "multi-provider-ha", useCase: "Multi-provider HA topology", provider: "Multiple providers", nodes: ["Primary writer", "Read mirror 01", "Read mirror 02"], details: ["One primary writer", "Two read mirrors", "Cross-provider placement"] },
  { slug: "sharded-postgresql", name: "Sharded PostgreSQL", description: "Consistent hash-key routing across regional shards.", topology: "Sharded", defaultName: "sharded-postgres", useCase: "Sharded PostgreSQL cluster", provider: "", nodes: ["Query router", "Shard 01", "Shard 02", "Shard 03"], details: ["Hash-key distribution", "Three initial shards", "Regional placement"] },
  { slug: "vpc-agent-bridge", name: "VPC Agent Bridge", description: "Route private RDS or MongoDB traffic over mTLS.", topology: "Private bridge", defaultName: "private-vpc-bridge", useCase: "", provider: "AWS RDS", nodes: ["Control plane", "VPC agent", "Private database"], details: ["Private network access", "Customer-hosted agent", "mTLS connection design"] },
] as const;

export type Blueprint = typeof blueprints[number];
