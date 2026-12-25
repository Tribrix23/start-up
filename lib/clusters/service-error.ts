export class ClusterServiceUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("The cluster service is temporarily unavailable.", {cause});
    this.name = "ClusterServiceUnavailableError";
  }
}
