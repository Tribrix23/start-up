export const onboardingGoals = [
  { value: "scaling", label: "Scaling outgrown databases", icon: "growth" },
  { value: "consolidating", label: "Consolidating providers", icon: "network" },
  { value: "failover", label: "High availability & failover", icon: "shield" },
  { value: "migrating", label: "Migrating off legacy infra", icon: "migrate" },
  { value: "latency", label: "Reducing regional latency", icon: "speed" },
  { value: "backups", label: "Automating backups", icon: "backup" },
  { value: "evaluating", label: "Starting a new project", icon: "rocket" },
  { value: "other", label: "Other", icon: "other" },
] as const;

export const onboardingSources = [
  { value: "search", label: "Google or Search", icon: "search" },
  { value: "github", label: "GitHub", icon: "github" },
  { value: "social", label: "X / Twitter", icon: "social" },
  { value: "youtube", label: "YouTube", icon: "video" },
  { value: "colleague", label: "Friend or colleague", icon: "people" },
  { value: "blog", label: "Blog or newsletter", icon: "book" },
  { value: "podcast", label: "Podcast or event", icon: "audio" },
  { value: "other", label: "Other", icon: "other" },
] as const;
