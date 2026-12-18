# Privacy readiness for live database processing

The product is currently a UI preview. A notice and frontend headers do not establish production compliance with RA 10173, its IRR, NPC circulars, or other jurisdictions' laws. The policy remains marked **Draft for review**.

## Current safeguards

- React text rendering, request-specific nonce CSP, inline-handler and iframe restrictions, MIME-sniffing protection, and origin checks on writes.
- Validated route identifiers, configuration values, and CLI workspace slugs.
- New-cluster passwords excluded from form submissions, URLs, persisted drafts, and logs by this implementation.
- UI workflows only; no real backend identity, permissions, routing, provisioning, or billing. A URL user ID is not authorization.

## Required before live customer processing

| Area | Evidence needed |
| --- | --- |
| Accountability | Identify the actual operator and its contact details. Assign the privacy function and assess applicable DPO/system registration obligations. Do not claim registration without evidence. |
| Data flows | Map metadata, SQL literals, records, results, credentials, logs, buffers, backups, remote support, and vendors for each feature. Identify plaintext access and every processing location. |
| Roles and lawful grounds | Determine PIC/PIP/subprocessor roles and lawful grounds per activity. Separately assess sensitive and privileged information. |
| Contracts | Execute DPAs covering instructions, confidentiality, safeguards, subprocessors, transfers, rights assistance, incidents, return/deletion, and audits where applicable. |
| Backend security | Implement and test authentication, authorization, tenant isolation, least privilege, administrative controls, revocation, and security monitoring. |
| Encryption and secrets | Verify transport security, agent authentication, protected storage/backups, secret management, key ownership, and rotation. Do not equate TLS with zero-knowledge or end-to-end encryption. |
| Logs | Exclude secrets and unnecessary payloads; redact identifying query literals; restrict access and verify hosting logs. |
| Vendors and transfers | Publish actual vendor identities, purposes, regions, access locations, authorization processes, and applicable transfer safeguards. |
| Retention | Approve actual periods for each category, including temporary buffers and backups. Test deletion/return, expiry, and provider credential revocation. |
| Incidents | Implement triage, containment, evidence preservation, and prompt customer reporting. Assess Philippine notification criteria and the applicable 72-hour notification window; test the escalation procedure. |
| Rights | Provide proportionate verification, controller referral, processor assistance, access/correction/objection/deletion/portability procedures, deadlines, and complaint information. |
| Governance | Conduct PIAs; implement privacy management, training, recovery testing, continuity plans, and applicable registration assessments. |
| Tracking and AI | Inventory cookies/analytics and gate optional processing where required. Separately assess AI vendors, profiling, and significant automated decisions. |
| Publication | Reconcile the policy with verified practices and contracts, set the applicable version/effective date, and obtain legal review for the markets served. |

## Primary references

- [RA 10173](https://privacy.gov.ph/data-privacy-act/)
- [IRR](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/)
- [NPC Circular 2023-06](https://privacy.gov.ph/wp-content/uploads/2024/03/NPC-Circular-Repeal-16-01-Signed.pdf)
- [NPC Circular 16-03](https://privacy.gov.ph/wp-content/uploads/2022/01/sgd-npc-circular-16-03-personal-data-breach-management.pdf)
- [NPC rights guidance](https://privacy.gov.ph/data-subject-rights/)
- [EDPB controller/processor guidance](https://www.edpb.europa.eu/sme/learn-the-basics/data-controller-or-data-processor_en)
