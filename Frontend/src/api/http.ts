import { config } from '@/config';
import type { ProblemDetail } from './types';

/** Error thrown for every non-2xx answer. `problem` is the RFC 7807 body when there is one. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetail | null;

  constructor(status: number, problem: ProblemDetail | null, fallback: string) {
    super(problem?.detail || problem?.title || fallback);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }

  /** Text shown to people: the ProblemDetail `detail`, else its title, else a plain sentence. */
  get userMessage(): string {
    return this.message;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
export const isNotFound = (e: unknown): boolean => isApiError(e) && e.status === 404;

type TokenProvider = () => Promise<string | undefined>;
let tokenProvider: TokenProvider = async () => undefined;
let onUnauthorized: () => void = () => {};

/** Called once by the auth layer: gives the client a fresh bearer token for each call. */
export function configureHttp(options: { getToken: TokenProvider; onUnauthorized?: () => void }) {
  tokenProvider = options.getToken;
  if (options.onUnauthorized) onUnauthorized = options.onUnauthorized;
}

export type Query = Record<string, string | number | boolean | null | undefined | Array<string | number>>;

export function buildUrl(path: string, query?: Query): string {
  const url = new URL(config.apiUrl + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      // URLSearchParams encodes "+" as %2B, which the services need for blood groups.
      url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value));
    }
  }
  return url.toString();
}

const fallbackMessage = (status: number) => {
  if (status === 0) return 'Can’t reach MediLink. Check your connection and try again.';
  if (status === 401) return 'Your session has expired. Sign in again.';
  if (status === 403) return 'You don’t have access to this.';
  if (status === 404) return 'This item doesn’t exist any more.';
  if (status >= 500) return 'The service is unavailable right now. Try again in a moment.';
  return `Request failed (${status}).`;
};

export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: { query?: Query; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const token = await tokenProvider();
  const headers: Record<string, string> = { Accept: 'application/json, application/problem+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError(0, null, fallbackMessage(0));
  }

  if (res.status === 401) onUnauthorized();

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const problem = data && typeof data === 'object' ? (data as ProblemDetail) : null;
    throw new ApiError(res.status, problem, fallbackMessage(res.status));
  }
  return data as T;
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>('GET', path, { query, signal }),
  post: <T>(path: string, body?: unknown, query?: Query) => request<T>('POST', path, { body, query }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
};
