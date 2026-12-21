/**
 * The one error type this package throws at callers. `message` is always a plain
 * sentence safe to show a user; extra detail (like container logs) goes into
 * `details` so it never leaks into the headline message.
 */
export class SandboxError extends Error {
  details?: string;

  constructor(message: string, options?: { details?: string; cause?: unknown }) {
    super(message);
    this.name = 'SandboxError';
    this.details = options?.details;
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}
