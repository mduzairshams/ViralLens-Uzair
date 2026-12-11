"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES,
  type DocumentMetadata,
  type DocumentStatus,
} from "@virallens/shared";
import {
  ApiClientError,
  deleteDocument,
  fetchDocuments,
  uploadPdf,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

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

function statusVariant(
  status: DocumentStatus
): "success" | "warning" | "destructive" {
  if (status === "uploaded") {
    return "success";
  }
  if (status === "failed") {
    return "destructive";
  }
  return "warning";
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
  const [deletingDocumentId, setDeletingDocumentId] = React.useState<
    string | null
  >(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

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

    try {
      const document = await uploadPdf(selectedFile, setUploadProgress);
      setSelectedFile(null);
      setSuccessMessage(`“${document.filename}” was uploaded successfully.`);
      await loadDocuments();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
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
      setDocuments((current) =>
        current.filter((item) => item.id !== document.id)
      );
      setSuccessMessage(`“${document.filename}” was deleted.`);
      await loadDocuments();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setDeletingDocumentId(null);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  };

  const handleDropzoneKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-primary" />
            Upload a PDF
          </CardTitle>
          <CardDescription>
            Add a private document to your workspace. PDF processing and chat
            will be introduced in a later phase.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            accept=".pdf,application/pdf"
            aria-label="Choose a PDF file"
            disabled={isUploading}
            onChange={(event) => {
              selectFile(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />

          <div
            role="button"
            tabIndex={0}
            aria-label="Choose a PDF or drop it here"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={handleDropzoneKeyDown}
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              const nextTarget = event.relatedTarget;
              if (
                !(nextTarget instanceof Node) ||
                !event.currentTarget.contains(nextTarget)
              ) {
                setIsDragging(false);
              }
            }}
            onDrop={handleDrop}
            className={`cursor-pointer rounded-xl border border-dashed px-5 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isDragging
                ? "border-primary bg-accent"
                : "border-border bg-background hover:border-primary/50 hover:bg-secondary/40"
            } ${isUploading ? "pointer-events-none opacity-60" : ""}`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary">
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              Drop a PDF here or{" "}
              <span className="text-primary">browse files</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              PDF only · Maximum {formatFileSize(maxFileSizeBytes)}
            </p>
          </div>

          {selectedFile ? (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => void handleUpload()}
                disabled={isUploading}
                className="sm:shrink-0"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading {uploadProgress}%
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    Upload PDF
                  </>
                )}
              </Button>
            </div>
          ) : null}

          {isUploading ? (
            <div
              className="h-2 overflow-hidden rounded-full bg-secondary"
              role="progressbar"
              aria-label="PDF upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={uploadProgress}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width]"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <section aria-labelledby="documents-list-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="documents-list-heading"
              className="text-base font-semibold text-foreground"
            >
              Your documents
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {documents.length}{" "}
              {documents.length === 1 ? "document" : "documents"}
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
            ) : null}
            Refresh
          </Button>
        </div>

        {isLoading ? (
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading your documents…
            </CardContent>
          </Card>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents yet"
            description="Upload a PDF to keep it securely in your private workspace."
          />
        ) : (
          <div className="grid gap-3">
            {documents.map((document) => (
              <Card key={document.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="break-words text-sm font-semibold text-foreground">
                        {document.filename}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(document.fileSize)} · Uploaded{" "}
                        {formatUploadDate(document.createdAt)}
                      </p>
                      <Badge variant={statusVariant(document.status)}>
                        {document.status}
                      </Badge>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDelete(document)}
                    disabled={deletingDocumentId !== null || isUploading}
                    aria-label={`Delete ${document.filename}`}
                    className="text-destructive hover:bg-destructive/5 hover:text-destructive sm:shrink-0"
                  >
                    {deletingDocumentId === document.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
