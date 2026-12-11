import type {
  ApiErrorResponse,
  AuthMeResponse,
  ChatRequest,
  ChatResponse,
  ConversationDetailResponse,
  ConversationListResponse,
  ConversationSummary,
  DeleteConversationResponse,
  DocumentChunksResponse,
  DocumentListResponse,
  DocumentMetadata,
  DocumentResponse,
  HealthCheckResponse,
  SemanticSearchRequest,
  SemanticSearchResponse,
} from "@virallens/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const DEFAULT_API_URL = "http://localhost:5000/api";
const REQUEST_TIMEOUT_MS = 5000;
const DOCUMENT_PROCESSING_TIMEOUT_MS = 10 * 60 * 1000;
const CHAT_REQUEST_TIMEOUT_MS = 60 * 1000;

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
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;
  const url = `${baseUrl}${normalizedEndpoint}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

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
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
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

  return apiRequest<T>(
    endpoint,
    {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${session.access_token}`,
      },
    },
    timeoutMs
  );
}

export async function authenticatedApiUpload<T>(
  endpoint: string,
  body: FormData,
  onProgress?: (progress: number) => void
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

  const normalizedEndpoint = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;

  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${getApiBaseUrl()}${normalizedEndpoint}`);
    request.setRequestHeader(
      "Authorization",
      `Bearer ${session.access_token}`
    );
    request.responseType = "json";
    request.timeout = 120_000;

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    request.onload = () => {
      const payload = request.response as
        | (T & ApiErrorResponse)
        | ApiErrorResponse
        | null;

      if (request.status < 200 || request.status >= 300) {
        reject(
          new ApiClientError(
            payload?.message ||
              `Request failed with status ${request.status}`,
            request.status,
            payload?.code
          )
        );
        return;
      }

      resolve(payload as T);
    };

    request.onerror = () => {
      reject(new ApiClientError("Unable to reach API server", 0, "NETWORK_ERROR"));
    };
    request.ontimeout = () => {
      reject(new ApiClientError("Request timed out", 408, "REQUEST_TIMEOUT"));
    };
    request.onabort = () => {
      reject(new ApiClientError("Upload was cancelled", 0, "UPLOAD_ABORTED"));
    };

    request.send(body);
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

export async function fetchDocuments(): Promise<DocumentListResponse> {
  return authenticatedApiRequest<DocumentListResponse>(
    "/documents",
    { method: "GET" }
  );
}

export async function uploadPdf(
  file: File,
  onProgress?: (progress: number) => void
): Promise<DocumentMetadata> {
  const body = new FormData();
  body.append("file", file);
  const response = await authenticatedApiUpload<DocumentResponse>(
    "/documents",
    body,
    onProgress
  );
  return response.document;
}

export async function processDocument(
  documentId: string
): Promise<DocumentMetadata> {
  const response = await authenticatedApiRequest<DocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/process`,
    { method: "POST" },
    DOCUMENT_PROCESSING_TIMEOUT_MS
  );
  return response.document;
}

export async function fetchDocumentChunks(
  documentId: string,
  limit = 20,
  offset = 0
): Promise<DocumentChunksResponse> {
  const query = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  return authenticatedApiRequest<DocumentChunksResponse>(
    `/documents/${encodeURIComponent(documentId)}/chunks?${query.toString()}`,
    { method: "GET" }
  );
}

export async function deleteDocument(documentId: string): Promise<void> {
  await authenticatedApiRequest(`/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
}

export async function semanticSearch(
  payload: SemanticSearchRequest
): Promise<SemanticSearchResponse> {
  return authenticatedApiRequest<SemanticSearchResponse>("/search/semantic", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function sendChatMessage(
  payload: ChatRequest
): Promise<ChatResponse> {
  return authenticatedApiRequest<ChatResponse>(
    "/chat",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    CHAT_REQUEST_TIMEOUT_MS
  );
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const response = await authenticatedApiRequest<ConversationListResponse>(
    "/conversations",
    { method: "GET" }
  );
  return response.conversations;
}

export async function fetchConversationDetail(
  conversationId: string
): Promise<ConversationDetailResponse> {
  return authenticatedApiRequest<ConversationDetailResponse>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    { method: "GET" }
  );
}

export async function deleteConversation(
  conversationId: string
): Promise<void> {
  await authenticatedApiRequest<DeleteConversationResponse>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" }
  );
}
