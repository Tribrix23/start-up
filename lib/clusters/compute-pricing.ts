import {business, developer, pro, type Billing} from "../pricing/plans.ts";

export const estimateHours = 730;
const usd = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"});
export const dollars = (cents: number) => usd.format(cents / 100);

function gateway(id: string, name: string, monthlyCents: number | null, hourlyCents: number | null = null) {
  return {id, name, monthlyCents, hourlyCents};
}
function dedicated(id: string, name: string, hourlyCents: number) {
  return gateway(id, name, hourlyCents * estimateHours, hourlyCents);
}

// Shared add-ons are pooled monthly quotes. Only dedicated gateways use hourly rates.
export const computeRates = {
  starter_edge: gateway("starter_edge", "Starter Edge", 0),
  shared_micro: gateway("shared_micro", "Shared Micro", 900),
  shared_small: gateway("shared_small", "Shared Small", 1900),
  shared_medium: gateway("shared_medium", "Shared Medium", 3900),
  dedicated_standard: dedicated("dedicated_standard", "Dedicated Standard", 15),
  dedicated_core: dedicated("dedicated_core", "Dedicated Core", 28),
  dedicated_plus: dedicated("dedicated_plus", "Dedicated Plus", 54),
  enterprise_mesh: dedicated("enterprise_mesh", "Enterprise Mesh", 107),
  enterprise_scale: dedicated("enterprise_scale", "Enterprise Scale", 213),
  custom: gateway("custom", "Custom", null),
};

export function formatComputePrice(rate: ReturnType<typeof gateway>) {
  if (rate.monthlyCents === null) return "Request a quote";
  if (rate.monthlyCents === 0) return "Included";
  return rate.hourlyCents === null ? dollars(rate.monthlyCents) + " / month" : dollars(rate.hourlyCents) + " / hour";
}

// The selection replaces this cluster's active tier. Pending requests elsewhere
// are excluded. Apply the account credit once and never offset the subscription.
export function computeQuote(planName: string, selected: string, otherActive: string[], billing: Billing = "monthly") {
  const plan = [developer, pro, business.basic, business.pro].find(p => p.name === planName);
  if (!plan) return null;
  let compute = 0;
  for (const id of [selected, ...otherActive]) {
    const rate = Object.values(computeRates).find(r => r.id === id);
    if (rate?.monthlyCents == null) return null;
    compute += rate.monthlyCents;
  }
  const subscription = plan.price[billing] * 100;
  const credit = Math.min(plan.computeCredit * 100, compute);
  return {subscription, compute, credit, total: subscription + compute - credit};
}
