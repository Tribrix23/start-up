# Contributing to Pollybase

Thank you for helping improve Pollybase. Useful contributions include bug reports, accessibility improvements, documentation, tests, and focused fixes. Follow the [Code of Conduct](CODE_OF_CONDUCT.md) when participating.

## Before you start

- Search existing issues and pull requests for related work.
- For a substantial feature or architecture change, discuss the problem and proposed behavior with a maintainer before implementing it.
- Report vulnerabilities privately using [SECURITY.md](SECURITY.md), rather than opening a public issue or pull request that discloses the problem.
- Describe features according to what the implementation actually supports. Do not present mockups, previews, or unverified integrations as production functionality.

## Repository and access boundaries

The repository includes the Next.js application, server routes, shared libraries, and database migrations. Server-side files under `app/api/` and `lib/` are source code, not browser-only code.

The current `.gitignore` excludes the private `backend/`, `deploy/`, and `sdk/` directories, environment files, and local runtime data. These directories may be present in an authorized maintainer's checkout but absent from a public clone. Do not force-add them, copy their contents into tracked directories, or change ignore rules to make a contribution work.

If your change needs private components, request an approved development setup from a maintainer. A contribution or repository invitation does not grant access to production, infrastructure, billing, customer databases, or secrets. Separate access arrangements do not replace the license of material already distributed under that license.

## Local setup

Use Node.js 22 with native TypeScript support to match the container runtime and run the repository's `.ts`-importing test scripts, together with npm and Git.

```sh
git clone https://github.com/Tribrix23/start-up.git
cd start-up
npm ci
```

Read [AGENTS.md](AGENTS.md). Before changing Next.js behavior, consult the relevant installed documentation in `node_modules/next/dist/docs/`; this project uses APIs that may differ from other Next.js versions.

Obtain any required development configuration through an approved private channel and keep it in an ignored local environment file. Use synthetic data and dedicated test credentials. Never point development or integration tests at a production database or a customer's connected provider.

```sh
npm run dev
```

The development launcher attempts to start the local Go backend if its configured local endpoint is unavailable. This needs Go and the separately authorized `backend/` source. If your checkout does not include it, arrange an approved development backend and its configuration before starting; do not use the production API as a substitute. Authenticated and data workflows also need the corresponding test services. UI-only changes may not need every integration enabled.

## Making a change

1. Create a branch for one focused change.
2. Follow the surrounding TypeScript, React, CSS Modules, and server-route conventions.
3. Preserve account ownership checks, MFA, scoped credentials, CSRF protections, and parameterized queries when changing authenticated workflows.
4. Keep secrets in server-only configuration. Never expose them through `NEXT_PUBLIC_` variables, logs, screenshots, fixtures, or client bundles.
5. Make schema changes additive where possible. Describe compatibility, migration order, recovery, and any data-loss risk. Coordinate changes to runtime schema definitions and standalone SQL migrations.
6. Update relevant documentation and add meaningful regression coverage for behavior changes.

For interface changes, consider mobile layouts, keyboard access, labels, focus handling, reduced motion, and loading, empty, success, and failure states.

## Validation

Run checks relevant to the change, including the project's standard checks when the required environment is available:

```sh
npm run lint
npx tsc --noEmit
npm run build
```

An example of local unit checks is:

```sh
node --conditions=react-server --test scripts/security.test.mjs scripts/dashboard-access.test.mjs
```

Some integration tests use `TEST_DATABASE_URL` or a disposable PostgreSQL harness. Inspect the script before running it and use a database created solely for testing; integration tests may create and drop schemas. The Google authentication harness is described in [Google sign-in setup](docs/google-sign-in.md).

In your pull request, distinguish tests that passed, tests that were skipped, and checks you could not run. Include the reason for any omitted check. A skipped database test is not evidence that a live database workflow works.

## Pull requests

Explain:

- The problem and the resulting behavior.
- The scope of the change and any compatibility or migration requirements.
- How it was verified, including limitations.
- Screenshots or recordings for visible changes, using synthetic data and redacted identifiers.

Keep commits understandable and avoid unrelated formatting or dependency changes. Include the lockfile when dependencies change. Do not commit build output, database dumps, private release archives, or credentials. Check staged files before committing; `.gitignore` does not protect files that are already tracked or files embedded in an archive.

Deployments, production configuration changes, release publication, and infrastructure changes require explicit maintainer authorization. Opening or merging a source change is not, by itself, permission to operate production systems.

## License and questions

Submit only material you are authorized to contribute. Contributions submitted for inclusion in this Apache-2.0 project are governed by the contribution terms in [LICENSE](LICENSE), unless explicitly stated otherwise. Identify third-party material and preserve required notices.

Use repository issues for ordinary development questions. For private project or access questions, contact [johndavidperez15@gmail.com](mailto:johndavidperez15@gmail.com). Never include credentials or customer data in your message.
