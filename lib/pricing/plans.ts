export type Billing = "monthly" | "annual";
export type BusinessTier = "basic" | "pro";

export const developer = {
  computeCredit: 0, name: "Developer", description: "For solo engineers testing multi-provider clusters.",
  price: { monthly: 0, annual: 0 }, action: "Start free",
  features: ["2 clusters · 2 connected databases", "2 sharded tables · 1 active topology", "2 active automations", "1.5 GB shared database & backup storage · 1 retained backup", "Migrations not included", "Community support"],
};

export const pro = {
  computeCredit: 5, name: "Pro", description: "Everything in Developer, plus migrations and production scale.",
  price: { monthly: 22, annual: 20 }, action: "Start 7-day trial",
  features: ["Everything in Developer, plus", "4 clusters · 15 connected databases", "5 sharded tables · 5 active topologies", "2 tables per migration · 1 retained backup · 3 GB storage", "4 active automations", "Sync replication & lag alerts"],
};

export const business = {
  basic: {
    computeCredit: 12, name: "Business Basic", description: "Everything in Pro, with faster sharding and account sharing.",
    price: { monthly: 49, annual: 44 }, action: "Choose Business Basic",
    features: ["Everything in Pro, plus", "8 clusters · 30 connected databases", "7 sharded tables · 10 active topologies", "4 tables per migration · 2 retained backups · 6 GB storage", "8 active automations · faster sharding", "Share with 1 account (+ paid seats)"],
  },
  pro: {
    computeCredit: 50, name: "Business Pro", description: "More capacity for growing teams, with priority support during business hours.",
    price: { monthly: 200, annual: 180 }, action: "Choose Business Pro",
    features: ["16 clusters · 60 connected databases", "9 sharded tables · 20 active topologies", "8 tables per migration · 4 retained backups · 12 GB storage", "16 active automations", "AI integration with higher token limits", "Priority business-hours support · 2 free team seats"],
  },
} satisfies Record<BusinessTier, typeof pro>;

export const enterprise = {
  computeCredit: null, name: "Enterprise", description: "For regulated teams needing VPC isolation and SLAs.",
  price: null, action: "Contact us",
  features: ["Custom cluster & database limits", "10 sharded tables by default · custom limits available", "Custom automation capacity", "Private VPC & mTLS enforcement", "99.99% uptime SLA", "Dedicated DBRE channel"],
};

export const comparison = [
  { title: "Infrastructure & Topologies", rows: [
    ["Clusters", "2", "4", "8", "16", "Custom"],
    ["Connected databases", "2", "15", "30", "60", "Custom"],
    ["Active topologies", "1", "5", "10", "20", "Custom"],
    ["Sharded tables", "2 tables", "5 tables", "7 tables", "9 tables", "10 by default · Contact us"],
    ["Included gateway", "Starter Edge", "Enhanced shared", "Priority shared", "Priority shared", "Custom"],
    ["Concurrent requests per included gateway", "5", "7", "9", "9", "Custom"],
    ["Monthly credit toward optional compute quotes", "None", "$5", "$12", "$50", "Custom"],
    ["Highest optional gateway", "Starter Edge", "Dedicated Standard", "Dedicated Core", "Enterprise Mesh", "Custom"],
    ["Initial sharding target per cluster (base)", "25 rows/sec", "75 rows/sec", "100 rows/sec", "200 rows/sec", "200 rows/sec"],
    ["Sharding & placement", "Included", "Included", "Faster sharding", "Faster sharding", "Dedicated"],
    ["Multi-provider federation", "—", "Included", "Included", "Included", "Included"],
  ] },
  { title: "Replication, Migrations & Recovery", rows: [
    ["Tables per migration", "Not included", "2 tables", "4 tables", "8 tables", "Custom"],
    ["Shared database & backup storage", "1.5 GB", "3 GB", "6 GB", "12 GB", "24 GB / custom"],
    ["Retained data backups", "1 backup", "1 backup", "2 backups", "4 backups", "Custom"],
    ["Replication & failover", "Async only", "Sync + alerts", "Guarded failover", "Guarded failover", "Multi-region SLA"],
    ["Warehouse sync volume", "—", "10M rows/mo", "50M rows/mo", "100M rows/mo", "Custom"],
  ] },
  { title: "Automation", rows: [
    ["Active automations", "2", "4", "8", "16", "Custom"],
  ] },
  { title: "Team, Security & Support", rows: [
    ["Team seats & sharing", "1 seat", "1 seat", "Share with 1 account (+ paid)", "2 free seats", "Custom"],
    ["Customer-hosted VPC agents", "—", "1 agent", "5 agents", "10 agents", "Custom + mTLS"],
    ["SAML SSO & audit logs", "—", "—", "Included", "Included", "Custom retention"],
    ["Support & response SLA", "Community", "Email (24h)", "Priority (4h)", "Priority (4h, business hours)", "24/7 DBRE"],
  ] },
];
