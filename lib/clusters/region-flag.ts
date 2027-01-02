const locations: Record<string, readonly [country: string, name: string]> = {
  "ap-northeast-1": ["jp", "Tokyo"],
  "ap-northeast-2": ["kr", "Seoul"],
  "ap-northeast-3": ["jp", "Osaka"],
  "ap-southeast-1": ["sg", "Singapore"],
  "ap-southeast-2": ["au", "Sydney"],
  "ap-southeast-4": ["au", "Melbourne"],
  "us-east-1": ["us", "N. Virginia"],
  "us-east-2": ["us", "Ohio"],
  "us-west-1": ["us", "N. California"],
  "us-west-2": ["us", "Oregon"],
  "us-gov-east-1": ["us", "GovCloud East"],
  "us-gov-west-1": ["us", "GovCloud West"],
  "eu-west-1": ["ie", "Ireland"],
  "eu-west-2": ["gb", "London"],
  "eu-central-1": ["de", "Frankfurt"],
  "azure-eastus2": ["us", "East US 2"],
  "azure-westus3": ["us", "West US 3"],
  "azure-gwc": ["de", "Germany West Central"],
};

export function regionFlagPath(region: string | null | undefined): string {
  return `/flags/${locations[region ?? ""]?.[0] ?? "auto"}.svg`;
}

export function regionName(region: string): string {
  return locations[region]?.[1] ?? region;
}
