export class ApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = status === 429 || status >= 500;
  }
}

/**
 * Safely parses a fetch Response as JSON without throwing SyntaxError on HTML 502/503 or empty bodies.
 */
export async function parseJsonSafe<T = Record<string, unknown>>(
  res: Response,
  serviceName: string
): Promise<T> {
  const raw = await res.text();
  let parsed: unknown = null;
  if (raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      if (!res.ok) {
        const hint = res.status >= 500 ? ' (temporary server error — try again)' : '';
        throw new ApiError(`${serviceName} returned HTTP ${res.status}${hint}`, res.status);
      }
      throw new ApiError(`${serviceName} returned an unexpected non-JSON response.`, 502);
    }
  }

  if (!res.ok) {
    const errObj = parsed as { error?: { message?: string } | string } | null;
    const detail =
      typeof errObj?.error === 'string'
        ? errObj.error
        : typeof errObj?.error?.message === 'string'
        ? errObj.error.message
        : `${serviceName} request failed (HTTP ${res.status})`;
    throw new ApiError(detail, res.status);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new ApiError(`${serviceName} returned an empty response.`, 502);
  }

  return parsed as T;
}
