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

export type DocumentStatus =
  | "uploading"
  | "uploaded"
  | "extracting"
  | "embedding"
  | "ready"
  | "processing"
  | "processed"
  | "failed";
export const DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
export const DEFAULT_EMBEDDING_DIMENSIONS = 768;

export interface DocumentMetadata {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  status: DocumentStatus;
  processingError: string | null;
  processingStartedAt: string | null;
  pagesCount: number | null;
  chunksCount: number;
  embeddingsCount: number;
  embeddingModel: string | null;
  pagesWithoutText: number[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentChunk {
  id: string;
  chunkIndex: number;
  content: string;
  pageStart: number;
  pageEnd: number;
  metadata: Record<string, unknown>;
  createdAt: string;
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

export interface DocumentChunksResponse {
  success: true;
  chunks: DocumentChunk[];
  total: number;
  limit: number;
  offset: number;
}

export interface DeleteDocumentResponse {
  success: true;
  message: string;
}

export interface SemanticSearchRequest {
  query: string;
  documentId?: string;
  limit?: number;
}

export interface SemanticSearchResultItem {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  pageStart: number;
  pageEnd: number;
  similarity: number;
}

export interface SemanticSearchResponse {
  success: true;
  query: string;
  results: SemanticSearchResultItem[];
  total: number;
}

export interface CitationSource {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  similarity: number;
}

export type ChatMessageRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  sources: CitationSource[];
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatRequest {
  conversationId?: string;
  message: string;
  documentId?: string;
}

export interface ChatResponse {
  success: true;
  conversation: ConversationSummary;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  sources: CitationSource[];
}

export interface ConversationListResponse {
  success: true;
  conversations: ConversationSummary[];
}

export interface ConversationDetailResponse {
  success: true;
  conversation: ConversationSummary;
  messages: ChatMessage[];
}

export interface DeleteConversationResponse {
  success: true;
  message: string;
}
