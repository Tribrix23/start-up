import { resources } from "./resources";
import { configurationGuides, toolGuides } from "./configuration-tools";
import { monitoringGuides, securityGuides } from "./monitoring-security";
import { dataGuides, scalingGuides } from "./operations";
import { sdkGuides } from "./sdks";
import { concepts } from "./concepts";
import { guides } from "./getting-started";
import { apiGuides } from "./api-reference";
import { frameworks } from "./content";

type Topic = { title: string; href: string; description: string };
export const sections: { title: string; items: readonly Topic[] }[] = [
  {
    title: "Getting started",
    items: Object.values(guides),
  },
  {
    title: "Core concepts",
    items: Object.values(concepts),
  },
  {
    title: "SDKs & libraries",
    items: Object.values(sdkGuides),
  },
  {
    title: "Frameworks",
    items: frameworks,
  },
  {
    title: "API reference",
    items: Object.values(apiGuides),
  },
  {
    title: "Data management",
    items: Object.values(dataGuides),
  },
  {
    title: "Scaling & reliability",
    items: Object.values(scalingGuides),
  },
  {
    title: "Monitoring",
    items: Object.values(monitoringGuides),
  },
  {
    title: "Security",
    items: Object.values(securityGuides),
  },
  {
    title: "Configuration",
    items: Object.values(configurationGuides),
  },
  {
    title: "Tools",
    items: Object.values(toolGuides),
  },
  {
    title: "Resources",
    items: Object.values(resources),
  },
];
