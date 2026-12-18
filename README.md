# Pollybase

Pollybase is a database control plane for unifying, scaling, and migrating infrastructure across PostgreSQL, MySQL, MongoDB, and analytical engines. The application provides topology previews, replication controls, federated SQL workflows, warehouse integrations, and a responsive dashboard experience.

## Features

- **Database topology** - preview clusters and visualize connected infrastructure.
- **Sharding** - explore hash and range shard placement with hotspot detection.
- **Replication** - review synchronous and asynchronous pipelines, lag telemetry, and failover readiness.
- **Query Studio** - work with federated SQL, execution plans, and read-only safeguards.
- **Warehouses** - map operational sources to Snowflake or BigQuery with lineage.
- **Provider connections** - connect RDS, Neon, Supabase, Atlas, AWS, and more.
- **Authentication and account flows** - login, registration, password recovery, legal panels, and account settings.

## Tech Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- CSS Modules
- Phosphor Icons
- Geist and Inter variable fonts

## Getting Started

### Prerequisites

- Node.js 20 or newer
- npm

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

### Production

```bash
npm run build
npm run start
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Project Structure

```text
app/                 App Router pages and layouts
components/          UI sections and feature components
lib/                 Shared content, configuration, and security utilities
public/              Static images and provider assets
scripts/             Repository validation scripts
docs/                Project documentation
```

## Main Routes

| Route | Purpose |
| --- | --- |
| `/` | Product landing page |
| `/pricing` | Plan and pricing overview |
| `/login` and `/register` | Authentication entry points |
| `/authenticate/login` and `/authenticate/register` | Authentication workspace |
| `/authenticate/forgot-password` | Password recovery |
| `/dashboard/[userId]/cluster` | Cluster dashboard |
| `/dashboard/[userId]/[clusterId]/workspace` | Cluster workspace |

## Development Notes

- The interface is primarily implemented under `components/` and routed through `app/`.
- Shared dashboard configuration and preview data live in `lib/dashboard/`.
- Global styles are defined in `app/globals.css`; feature-specific styles use CSS Modules.
- Theme behavior is handled through the dashboard theme utilities.

## Validation

Run the available project checks before submitting changes:

```bash
npm run lint
npm run build
```

## License

No license has been declared for this repository. Add an appropriate `LICENSE` file before distributing or deploying the project publicly.
