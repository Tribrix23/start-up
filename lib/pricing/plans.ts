export type Billing = "monthly" | "annual";
export type BusinessTier = "basic" | "pro";

export const developer = {
  name: "Developer", description: "For solo engineers testing multi-provider clusters.",
  price: { monthly: 0, annual: 0 }, action: "Start free",
  features: ["2 connected databases", "Sharding & 1 active topology", "Query Studio (read & explain)", "Community support"],
};

export const pro = {
  name: "Pro", description: "Everything in Developer, plus migrations and production scale.",
  price: { monthly: 22, annual: 20 }, action: "Start 7-day trial",
  features: ["Everything in Developer", "Database migrations & cutover", "15 connected databases · 5 topologies", "Sync replication & lag alerts"],
};

export const business = {
  basic: {
    name: "Business Basic", description: "Everything in Pro, with faster sharding and account sharing.",
    price: { monthly: 49, annual: 44 }, action: "Choose Business Basic",
    features: ["Everything in Pro", "2× as many connected databases as Pro", "Migrations & faster sharding", "Share with 1 account (+ paid seats)"],
  },
  pro: {
    name: "Business Pro", description: "More databases, expanded AI tokens, and 24/7 personal support.",
    price: { monthly: 99, annual: 89 }, action: "Choose Business Pro",
    features: ["5× as many connected databases as Business Basic", "AI integration with higher token limits", "24/7 personal customer support", "2 free team seats included"],
  },
} satisfies Record<BusinessTier, typeof pro>;

export const enterprise = {
  name: "Enterprise", description: "For regulated teams needing VPC isolation and SLAs.",
  price: null, action: "Contact sales",
  features: ["Unlimited databases & regions", "Private VPC & mTLS enforcement", "99.99% uptime SLA", "Dedicated DBRE channel"],
};

export const comparison = [
  { title: "Infrastructure & Topologies", rows: [
    ["Connected databases", "2", "15", "2× Pro", "5× Business Basic", "Unlimited"],
    ["Active topologies", "1", "5", "Unlimited", "Unlimited", "Unlimited"],
    ["Sharding & placement", "Included", "Included", "Faster sharding", "Faster sharding", "Dedicated"],
    ["Multi-provider federation", "—", "Included", "Included", "Included", "Included"],
  ] },
  { title: "Replication, Migrations & Warehouses", rows: [
    ["Database migrations & cutover", "—", "Included", "Included", "Included", "Included"],
    ["Replication & failover", "Async only", "Sync + alerts", "Guarded failover", "Guarded failover", "Multi-region SLA"],
    ["Warehouse sync volume", "—", "10M rows/mo", "50M rows/mo", "250M rows/mo", "Custom"],
  ] },
  { title: "Query Studio & AI", rows: [
    ["Query Studio", "Read & explain", "Full + history", "Full + team shared", "Full + team shared", "Custom"],
  ] },
  { title: "Team, Security & Support", rows: [
    ["Team seats & sharing", "1 seat", "1 seat", "Share with 1 account (+ paid)", "2 free seats", "Unlimited"],
    ["Customer-hosted VPC agents", "—", "1 agent", "5 agents", "15 agents", "Unlimited + mTLS"],
    ["SAML SSO & audit logs", "—", "—", "Included", "Included", "Custom retention"],
    ["Support & response SLA", "Community", "Email (24h)", "Priority (4h)", "24/7 personal", "24/7 DBRE"],
  ] },
];
