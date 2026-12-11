import type {
  ApiErrorResponse,
  AuthMeResponse,
  HealthCheckResponse,
} from "@virallens/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const DEFAULT_API_URL = "http://localhost:5000/api";
const REQUEST_TIMEOUT_MS = 5000;

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  return (configured || DEFAULT_API_URL).replace(/\/+$/, "");
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;
  const url = `${baseUrl}${normalizedEndpoint}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      signal: options.signal ?? controller.signal,
      cache: "no-store",
    });

    const isJson = response.headers
      .get("content-type")
      ?.includes("application/json");
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      const errorPayload = payload as ApiErrorResponse | null;
      throw new ApiClientError(
        errorPayload?.message || `Request failed with status ${response.status}`,
        response.status,
        errorPayload?.code
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError("Request timed out", 408, "REQUEST_TIMEOUT");
    }
    throw new ApiClientError(
      error instanceof Error ? error.message : "Unable to reach API server",
      0,
      "NETWORK_ERROR"
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Sends an authenticated API request by automatically attaching the active
 * Supabase Bearer access token. Handles missing or expired sessions cleanly.
 */
export async function authenticatedApiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) {
    throw new ApiClientError(
      "Supabase authentication is not configured",
      503,
      "SUPABASE_NOT_CONFIGURED"
    );
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new ApiClientError(
      "Your session has expired. Please sign in again.",
      401,
      "SESSION_EXPIRED"
    );
  }

  return apiRequest<T>(endpoint, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${session.access_token}`,
    },
  });
}

export async function checkApiHealth(): Promise<HealthCheckResponse> {
  return apiRequest<HealthCheckResponse>("/health", {
    method: "GET",
  });
}

export async function fetchCurrentUserProfile(): Promise<AuthMeResponse> {
  return authenticatedApiRequest<AuthMeResponse>("/auth/me", {
    method: "GET",
  });
}
