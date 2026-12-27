/** A request that the API refused, or that did not reach it. */
export class ApiError extends Error {
  /** 0 if there was no answer. */
  readonly status: number;
  readonly path: string;
  /** What the API says. Validation errors are a list, others a single text. */
  readonly messages: string[];

  constructor(status: number, path: string, body?: unknown) {
    super(`${path} answered ${String(status)}`);
    this.status = status;
    this.path = path;
    const message = (body as { message?: unknown } | null | undefined)?.message;
    this.messages = [message].flat().filter((text) => typeof text === 'string');
  }
}

export const isUnauthorized = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 401;
