export interface HealthCheckResponse {
  success: boolean;
  message: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code?: string;
  timestamp: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthMeResponse {
  success: true;
  user: UserProfile;
}

export type DocumentStatus = "uploading" | "uploaded" | "failed";
export const DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

export interface DocumentMetadata {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentListResponse {
  success: true;
  documents: DocumentMetadata[];
  maxFileSizeBytes: number;
}

export interface DocumentResponse {
  success: true;
  document: DocumentMetadata;
}

export interface DeleteDocumentResponse {
  success: true;
  message: string;
}
