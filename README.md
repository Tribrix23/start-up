# Pollybase

Pollybase is a database control plane for unifying, scaling, and migrating infrastructure across PostgreSQL, MySQL, MongoDB, and analytical engines. The application provides topology orchestration, replication and sharding policies, TLS-verified database connections, scoped API keys, and a responsive dashboard experience.

## Features

- **Database topology** - organize clusters and visually connect compatible database instances.
- **Sharding & policies** - configure hash, range, and time sharding, replication, routing, and resilience policies.
- **Automation** - schedule read-only health checks across policy-connected databases.
- **Provider connections** - connect and TLS-verify AWS RDS / PostgreSQL, Neon, Supabase, and MongoDB Atlas instances with AES-256-GCM encrypted credentials.
- **Authentication & security** - session auth, email verification, MFA (authenticator app, passkeys, email codes, recovery codes), personal access tokens, and scoped cluster API keys.
- **Documentation hub** - interactive guides, quickstart snippets, and framework integration references at `/docs`.

## Tech Stack

- Next.js 16 App Router (Turbopack)
- React 19
- TypeScript
- Go cluster & account backend (`backend/`)
- PostgreSQL (`database/`)
- Tailwind CSS 4 & CSS Modules
- Phosphor Icons
- Geist and Inter variable fonts

## Getting Started

### Prerequisites

- Node.js 20 or newer
- npm
- Go 1.22+ and PostgreSQL (for full backend persistence; optional when using local UI dev auth bypass)

### Installation

```bash
git clone <repository-url>
cd start-up
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Local UI Development (Auth Bypass):** To design or test authenticated dashboard pages locally without running PostgreSQL or the Go backend, add `DEV_BYPASS_AUTH=true` to a gitignored `.env.local` file and run `npm run dev`. This bypass is double-gated (`NODE_ENV === "development"` and `DEV_BYPASS_AUTH === "true"`) and is never active in production builds.

### Production

```bash
npm run build
npm run start
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Next.js dev server (and Go backend unless bypassed/running) |
| `npm run build` | Create a production Next.js build |
| `npm run build:with-cli` | Build the Pollybase CLI alongside the production Next.js build |
| `npm run cli:build` | Build the standalone Pollybase CLI |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run sql:up` | Start local native SQL sharding infrastructure |
| `npm run sql:status` | Check local native SQL sharding status |
| `npm run sql:test` | Run native SQL sharding tests |
| `npm run sql:add-worker` | Add a local native SQL sharding worker |
| `npm run sql:stop` | Stop local native SQL sharding infrastructure |

## Project Structure

```text
app/                 App Router pages, layouts, and API route proxies
backend/             Go cluster, topology, sharding, and account backend service
components/          UI sections, auth views, docs, and dashboard components
database/            PostgreSQL schema and migrations
docs/                Feature, security, and operational documentation
infra/               Local native SQL and infrastructure helpers
lib/                 Shared content, auth, cluster config, and security utilities
public/              Static images and provider assets
scripts/             Dev runner, CLI builder, and SQL orchestration scripts
```

## Main Routes

| Route | Purpose |
| --- | --- |
| `/` | Product landing page |
| `/docs` | Documentation, quickstart snippets, and framework guides |
| `/pricing` | Plan and pricing overview |
| `/login` and `/register` | Authentication entry points |
| `/authenticate/login` and `/authenticate/register` | Authentication workspace |
| `/authenticate/forgot-password` | Password recovery |
| `/dashboard/[userId]/cluster` | Cluster directory & onboarding |
| `/dashboard/[userId]/[clusterId]/workspace` | Cluster workspace (Overview, Databases, Topology, Policies, Automation, Data, Operations, Monitoring, Logs, Settings) |
| `/dashboard/[userId]/account` | Account preferences, MFA/security, access tokens, notifications, billing, and session activity |

## Development Notes

- The interface is primarily implemented under `components/` and routed through `app/`.
- Shared dashboard configuration, theme utilities, and preview/mock helpers live in `lib/dashboard/` and `lib/clusters/`.
- Global styles are defined in `app/globals.css`; feature-specific styles use CSS Modules.
- Detailed backend and security design notes live under `docs/`.

## Validation

Run the available project checks before submitting changes:

```bash
npm run lint
npm run build
```

## License

Licensed under the [Apache License 2.0](LICENSE).

Copyright 2026 Pollybase contributors.
