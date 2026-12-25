# Security Policy

Pollybase handles account sessions, database connections, and application data. Please report suspected vulnerabilities privately so they can be assessed without exposing users or their infrastructure.

## Report a vulnerability

Email **[johndavidperez15@gmail.com](mailto:johndavidperez15@gmail.com)** with the subject **Pollybase security report**.

If enabled for the repository, you may instead use GitHub's [private vulnerability reporting](https://github.com/Tribrix23/start-up/security/advisories/new). If that option is unavailable, use email. Do not disclose a suspected vulnerability in a public issue, pull request, discussion, or screenshot.

Include, where available:

- A description of the issue and its potential impact.
- The affected component, commit, or deployment version.
- Preconditions and concise reproduction steps using synthetic data.
- Expected behavior and observed behavior.
- A minimal proof of concept or redacted evidence.
- A safe way to contact you and any disclosure constraints.

Do not send passwords, private keys, OAuth secrets, session cookies, access tokens, full connection strings, customer records, or production database dumps. Explain where a leaked secret was found without repeating the secret. Ask for a suitable transfer method before sending sensitive evidence.

## Response and disclosure

Maintainers will assess reports, seek clarification where necessary, and coordinate mitigation and disclosure with the reporter. Prioritization considers exploitability, affected users, and the risk to accounts and data. Response and remediation timing depend on severity and maintainer availability; no fixed service-level commitment is offered.

Please coordinate public disclosure while an issue is being assessed and remediated. Reporter credit can be discussed privately and will not intentionally include identifying details without consent. This project does not offer a standing bug bounty or guarantee a reward.

## Supported code

Security fixes are prioritized for the current default branch and the deployment maintained by the project owner. Historical commits, forks, previews, and older releases are not guaranteed backports. Include an exact version or commit in your report; the deployed service may differ from the repository's latest code.

Pollybase is under active development. The existence of this policy does not establish that a release has received an independent security audit or is suitable for every production workload.

## Safe testing boundaries

Test only local or isolated environments you own or have explicit authorization to assess, using disposable accounts and synthetic data. This policy does not authorize testing the live Pollybase service, its infrastructure, or customer-connected databases.

Without separate written authorization, do not:

- Access, change, export, or retain another person's data or credentials.
- Run denial-of-service, load, destructive, or resource-exhaustion tests against shared services.
- Use credential stuffing, phishing, social engineering, or malware.
- Modify cloud resources, backups, billing settings, or production access controls.
- Continue beyond the minimum needed to identify an issue if you encounter real user data.

If you unexpectedly encounter sensitive information, stop, do not copy it, and report the circumstances privately. A third-party integration does not extend authorization to the provider's systems; use that provider's reporting process for issues in its own service.

## Credentials and deployment hygiene

Use dedicated development credentials and keep configuration server-side. Review staged files and generated artifacts before sharing them. An ignored directory or environment file is not a secret-management boundary, and ignoring a previously tracked secret does not remove it from Git history.

If a credential may have been exposed, notify the maintainer privately. An authorized operator should revoke or rotate the affected credential, assess access, and coordinate any session revocation or history cleanup. Do not regenerate encryption keys as an ad hoc response: existing encrypted data may require the original keys for recovery.

For contribution practices, see [CONTRIBUTING.md](CONTRIBUTING.md). For community behavior concerns, see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
