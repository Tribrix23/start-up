# Gateway compute quotes

Singapore and Tokyo use the same USD estimates. Shared upgrades use pooled capacity with no dedicated memory reservation. Dedicated estimates assume 730 hours per month.

| Gateway | Monthly USD | Basis | Minimum subscription |
| --- | ---: | --- | --- |
| Starter Edge | 0.00 | Included | Developer |
| Shared Micro | 9.00 | Monthly | Pro |
| Shared Small | 19.00 | Monthly | Pro |
| Shared Medium | 39.00 | Monthly | Pro |
| Dedicated Standard | 109.50 | $0.15/hour | Pro |
| Dedicated Core | 204.40 | $0.28/hour | Business Basic |
| Dedicated Plus | 394.20 | $0.54/hour | Business Pro |
| Enterprise Mesh | 781.10 | $1.07/hour | Business Pro |
| Enterprise Scale | 1554.90 | $2.13/hour | Enterprise |
| Custom | Quote | Quote | Enterprise |

The monthly estimate adds the selected gateway and other active gateways to the subscription. Subtract one credit per account, capped at the total compute amount. Pro receives $5, Business Basic $12 and Business Pro $50. Enterprise uses negotiated terms. Annual estimates use the monthly equivalent of the annual subscription. Storage, transfer, taxes, other pending requests and trial discounts are excluded.

For example, a monthly Pro account with one Shared Micro gateway would pay $22 + $9 - $5 = $26. Adding a second Shared Micro would bring the estimate to $35.

Saving submits a request only. Confirm capacity, costs after credits, deployment and the final quote before activation. Automated checkout and invoice credits are unavailable. The [catalog](../lib/clusters/compute-pricing.ts) provides estimates only.
