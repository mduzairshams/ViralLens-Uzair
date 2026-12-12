"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES,
  type DocumentChunk,
  type DocumentMetadata,
  type DocumentStatus,
} from "@virallens/shared";
import {
  ApiClientError,
  deleteDocument,
  fetchDocumentChunks,
  fetchDocuments,
  processDocument,
  uploadPdf,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "ready" | "in_progress" | "failed";
type SortOrder = "newest" | "oldest" | "name_asc";

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function formatFileSize(fileSize: number): string {
  if (fileSize < 1024 * 1024) {
    return `${Math.max(1, Math.round(fileSize / 1024))} KB`;
  }
  return `${(fileSize / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(date);
}

function isInFlightProcessingStatus(status: DocumentStatus): boolean {
  return (
    status === "extracting" ||
    status === "embedding" ||
    status === "processing"
  );
}

function isStaleProcessing(document: DocumentMetadata): boolean {
  if (!isInFlightProcessingStatus(document.status)) {
    return false;
  }
  const startedAt = document.processingStartedAt
    ? new Date(document.processingStartedAt).getTime()
    : Number.NaN;
  return !Number.isFinite(startedAt) || Date.now() - startedAt > 30 * 60 * 1000;
}

function getStatusLabel(document: DocumentMetadata): string {
  if (isStaleProcessing(document)) {
    return "Processing stalled";
  }
  switch (document.status) {
    case "ready":
    case "processed":
      return "Ready for retrieval";
    case "extracting":
    case "processing":
      return "Extracting text";
    case "embedding":
      return "Generating embeddings";
    case "uploaded":
      return "Uploaded";
    case "failed":
      return "Failed";
    default:
      return "Uploading";
  }
}

export function DocumentsManager() {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = React.useState<DocumentMetadata[]>([]);
  const [maxFileSizeBytes, setMaxFileSizeBytes] = React.useState(
    DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES
  );
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [processingDocumentId, setProcessingDocumentId] = React.useState<
    string | null
  >(null);
  const [deletingDocumentId, setDeletingDocumentId] = React.useState<
    string | null
  >(null);
  const [previewDocumentId, setPreviewDocumentId] = React.useState<
    string | null
  >(null);
  const [previewChunks, setPreviewChunks] = React.useState<DocumentChunk[]>([]);
  const [previewChunkOffset, setPreviewChunkOffset] = React.useState(0);
  const [previewChunkTotal, setPreviewChunkTotal] = React.useState(0);
  const [isLoadingChunks, setIsLoadingChunks] = React.useState(false);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Archive search, filter & sort
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [sortOrder, setSortOrder] = React.useState<SortOrder>("newest");

  const loadDocuments = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchDocuments();
      setDocuments(result.documents);
      setMaxFileSizeBytes(result.maxFileSizeBytes);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const selectFile = (file: File | undefined) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setSelectedFile(null);

    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMessage("Choose a file with a .pdf extension.");
      return;
    }

    if (file.type && file.type !== "application/pdf") {
      setErrorMessage("The selected file is not identified as a PDF.");
      return;
    }

    if (file.size === 0) {
      setErrorMessage("The selected PDF is empty.");
      return;
    }

    if (file.size > maxFileSizeBytes) {
      setErrorMessage(
        `The maximum file size is ${formatFileSize(maxFileSizeBytes)}.`
      );
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);
    setSuccessMessage(null);

    let uploadedDocument: DocumentMetadata | null = null;
    try {
      uploadedDocument = await uploadPdf(selectedFile, setUploadProgress);
      setSelectedFile(null);
      setSuccessMessage(
        `“${uploadedDocument.filename}” was uploaded. Extracting text and generating embeddings…`
      );
      setIsUploading(false);
      setProcessingDocumentId(uploadedDocument.id);
      const document = await processDocument(uploadedDocument.id);
      await loadDocuments();
      if (document.status === "ready" || document.status === "processed") {
        setSuccessMessage(
          `“${document.filename}” is ready for semantic retrieval.`
        );
      } else {
        setSuccessMessage(null);
        setErrorMessage(
          document.processingError ??
            "The PDF was uploaded, but its text or embeddings could not be processed."
        );
      }
    } catch (error) {
      await loadDocuments();
      setErrorMessage(
        uploadedDocument
          ? `The PDF was uploaded, but processing could not be completed: ${getErrorMessage(error)}`
          : getErrorMessage(error)
      );
    } finally {
      setIsUploading(false);
      setProcessingDocumentId(null);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleProcess = async (document: DocumentMetadata) => {
    setProcessingDocumentId(document.id);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const processedDocument = await processDocument(document.id);
      await loadDocuments();
      if (
        processedDocument.status === "ready" ||
        processedDocument.status === "processed"
      ) {
        setSuccessMessage(
          `“${processedDocument.filename}” is ready for semantic retrieval.`
        );
      } else {
        setErrorMessage(
          processedDocument.processingError ??
            "The PDF text or embeddings could not be processed. Please retry."
        );
      }
    } catch (error) {
      await loadDocuments();
      setErrorMessage(getErrorMessage(error));
    } finally {
      setProcessingDocumentId(null);
    }
  };

  const loadChunkPage = async (documentId: string, offset: number) => {
    setIsLoadingChunks(true);
    setPreviewError(null);
    try {
      const result = await fetchDocumentChunks(documentId, 10, offset);
      setPreviewChunks(result.chunks);
      setPreviewChunkOffset(result.offset);
      setPreviewChunkTotal(result.total);
    } catch (error) {
      setPreviewError(getErrorMessage(error));
    } finally {
      setIsLoadingChunks(false);
    }
  };

  const handleTogglePreview = async (documentId: string) => {
    if (previewDocumentId === documentId) {
      setPreviewDocumentId(null);
      setPreviewChunks([]);
      setPreviewError(null);
      return;
    }
    setPreviewDocumentId(documentId);
    setPreviewChunkOffset(0);
    setPreviewChunks([]);
    setPreviewError(null);
    await loadChunkPage(documentId, 0);
  };

  const handleDelete = async (document: DocumentMetadata) => {
    const confirmed = window.confirm(
      `Delete “${document.filename}”? This permanently removes the stored PDF.`
    );
    if (!confirmed) {
      return;
    }

    setDeletingDocumentId(document.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await deleteDocument(document.id);
      if (previewDocumentId === document.id) {
        setPreviewDocumentId(null);
        setPreviewChunks([]);
      }
      setDocuments((current) =>
        current.filter((item) => item.id !== document.id)
      );
      setSuccessMessage(`“${document.filename}” was deleted.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setDeletingDocumentId(null);
    }
  };

  const filteredDocuments = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = documents.filter((doc) => {
      if (q && !doc.filename.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter === "ready") {
        return doc.status === "ready" || doc.status === "processed";
      }
      if (statusFilter === "failed") {
        return doc.status === "failed" || isStaleProcessing(doc);
      }
      if (statusFilter === "in_progress") {
        return (
          isInFlightProcessingStatus(doc.status) ||
          doc.status === "uploaded" ||
          doc.status === "uploading"
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "name_asc") {
        return a.filename.localeCompare(b.filename);
      }
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === "oldest" ? dateA - dateB : dateB - dateA;
    });
  }, [documents, searchQuery, statusFilter, sortOrder]);

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-serif text-3xl tracking-tight text-foreground">
            Document Archive
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Private PDF repository. Maximum file size{" "}
            {formatFileSize(maxFileSizeBytes)}.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadDocuments()}
          disabled={isLoading || isUploading}
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>Refresh</span>
        </Button>
      </div>

      {/* Upload Zone */}
      <section aria-label="Upload PDF" className="rounded-md border border-border bg-card p-5">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!isUploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            if (!isUploading) {
              selectFile(event.dataTransfer.files[0]);
            }
          }}
          className={cn(
            "flex flex-col items-center justify-between gap-4 rounded-md border border-dashed p-5 transition-colors sm:flex-row",
            isDragging
              ? "border-[#111111] bg-background"
              : "border-border bg-background/50"
          )}
        >
          <input
            ref={fileInputRef}
            id="pdf-upload-input"
            type="file"
            accept=".pdf,application/pdf"
            disabled={isUploading}
            onChange={(event) => selectFile(event.target.files?.[0])}
            className="sr-only"
          />

          <div className="flex items-center gap-3.5 text-left">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                {selectedFile
                  ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                  : "Add a PDF to your private archive"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Drop a .pdf file here or choose from your computer.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose PDF
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedFile || isUploading}
              onClick={() => void handleUpload()}
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Uploading {uploadProgress}%</span>
                </>
              ) : (
                <span>Upload PDF</span>
              )}
            </Button>
          </div>
        </div>

        {isUploading ? (
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Uploading and preparing extraction…</span>
              <span className="font-mono">{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-[#111111] transition-[width] duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-md border border-[#111111]/25 bg-background p-3 text-xs text-foreground"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-md border border-border bg-background p-3 text-xs text-foreground"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        ) : null}
      </section>

      {/* Archive Filter Bar & Table/List */}
      <section aria-labelledby="documents-list-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3
              id="documents-list-heading"
              className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
            >
              Indexed Files ({filteredDocuments.length} of {documents.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by filename…"
                aria-label="Filter documents by filename"
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by processing status"
              className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "ready", label: "Ready" },
                  { id: "in_progress", label: "Active" },
                  { id: "failed", label: "Failed" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                    statusFilter === tab.id
                      ? "bg-[#111111] text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort documents"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name_asc">Name (A–Z)</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-md border border-border bg-card py-12 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading your documents…</span>
          </div>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents yet"
            description="Upload a PDF to keep it securely in your private archive."
          />
        ) : filteredDocuments.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching documents"
            description="Try clearing your search query or switching the status filter."
          />
        ) : (
          <div className="overflow-hidden rounded-md border border-border bg-card">
            {/* Table header (desktop) */}
            <div className="hidden grid-cols-12 gap-4 border-b border-border bg-background/60 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground md:grid">
              <div className="col-span-5">Document</div>
              <div className="col-span-2">Type / Size</div>
              <div className="col-span-2">Uploaded</div>
              <div className="col-span-3 text-right">Status &amp; Actions</div>
            </div>

            <div className="divide-y divide-border">
              {filteredDocuments.map((document) => (
                <div key={document.id} className="transition-colors hover:bg-background/40">
                  <div className="grid grid-cols-1 gap-3 px-4 py-3.5 md:grid-cols-12 md:items-center md:gap-4">
                    {/* Name & metadata */}
                    <div className="min-w-0 md:col-span-5">
                      <div className="flex items-start gap-2.5">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium text-foreground">
                            {document.filename}
                          </p>
                          {document.status === "ready" ||
                          document.status === "processed" ? (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {document.pagesCount ?? 0}{" "}
                              {document.pagesCount === 1 ? "page" : "pages"} ·{" "}
                              {document.chunksCount}{" "}
                              {document.chunksCount === 1 ? "chunk" : "chunks"} ·{" "}
                              {document.embeddingsCount}{" "}
                              {document.embeddingsCount === 1
                                ? "embedding"
                                : "embeddings"}
                            </p>
                          ) : null}
                          {document.processingError ? (
                            <p
                              className="mt-1 text-xs text-foreground underline decoration-1 underline-offset-2"
                              role="alert"
                            >
                              {document.processingError}
                            </p>
                          ) : null}
                          {document.pagesWithoutText.length > 0 ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              No selectable text on page
                              {document.pagesWithoutText.length === 1 ? "" : "s"}{" "}
                              {document.pagesWithoutText.join(", ")}.
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Type & Size */}
                    <div className="text-xs text-muted-foreground md:col-span-2">
                      PDF · {formatFileSize(document.fileSize)}
                    </div>

                    {/* Date */}
                    <div className="text-xs text-muted-foreground md:col-span-2">
                      {formatUploadDate(document.createdAt)}
                    </div>

                    {/* Status & Actions */}
                    <div className="flex flex-wrap items-center gap-2 md:col-span-3 md:justify-end">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            document.status === "ready" ||
                              document.status === "processed"
                              ? "bg-[#111111]"
                              : document.status === "failed" ||
                                  isStaleProcessing(document)
                                ? "border border-[#111111]"
                                : "bg-[#737373] animate-pulse"
                          )}
                        />
                        {getStatusLabel(document)}
                      </span>

                      {document.status === "uploaded" ||
                      document.status === "failed" ||
                      isStaleProcessing(document) ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleProcess(document)}
                          disabled={processingDocumentId !== null || isUploading}
                        >
                          {processingDocumentId === document.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          {document.status === "failed" ||
                          isStaleProcessing(document)
                            ? "Retry"
                            : "Process"}
                        </Button>
                      ) : null}

                      {document.status === "ready" ||
                      document.status === "processed" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleTogglePreview(document.id)}
                          aria-label={
                            previewDocumentId === document.id
                              ? `Hide text for ${document.filename}`
                              : `View text for ${document.filename}`
                          }
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span className="sr-only sm:not-sr-only">
                            {previewDocumentId === document.id
                              ? "Hide text"
                              : "View text"}
                          </span>
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDelete(document)}
                        disabled={
                          deletingDocumentId !== null ||
                          isUploading ||
                          processingDocumentId === document.id
                        }
                        aria-label={`Delete ${document.filename}`}
                      >
                        {deletingDocumentId === document.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span className="sr-only sm:not-sr-only">Delete</span>
                      </Button>
                    </div>
                  </div>

                  {/* Expandable extracted text preview */}
                  {previewDocumentId === document.id ? (
                    <div className="space-y-3 border-t border-border bg-background/50 p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Extracted text and page references
                      </h4>
                      {previewError ? (
                        <p role="alert" className="text-xs text-foreground">
                          {previewError}
                        </p>
                      ) : null}
                      {isLoadingChunks ? (
                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading extracted text…
                        </p>
                      ) : previewChunks.length > 0 ? (
                        <div className="space-y-2.5">
                          {previewChunks.map((chunk) => (
                            <article
                              key={chunk.id}
                              className="rounded-md border border-border bg-card p-3"
                            >
                              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                                Chunk {chunk.chunkIndex + 1} ·{" "}
                                {chunk.pageStart === chunk.pageEnd
                                  ? `Page ${chunk.pageStart}`
                                  : `Pages ${chunk.pageStart}–${chunk.pageEnd}`}
                              </p>
                              <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-foreground">
                                {chunk.content}
                              </pre>
                            </article>
                          ))}
                          <div className="flex items-center justify-between pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void loadChunkPage(
                                  document.id,
                                  Math.max(0, previewChunkOffset - 10)
                                )
                              }
                              disabled={
                                previewChunkOffset === 0 || isLoadingChunks
                              }
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                              Previous
                            </Button>
                            <span className="text-xs text-muted-foreground">
                              {previewChunkOffset + 1}–
                              {Math.min(
                                previewChunkOffset + previewChunks.length,
                                previewChunkTotal
                              )}{" "}
                              of {previewChunkTotal}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void loadChunkPage(
                                  document.id,
                                  previewChunkOffset + 10
                                )
                              }
                              disabled={
                                previewChunkOffset + previewChunks.length >=
                                  previewChunkTotal || isLoadingChunks
                              }
                            >
                              Next
                              <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ) : previewError ? null : (
                        <p className="text-xs text-muted-foreground">
                          No extracted text is available.
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
