import multer from "multer";
import { Router, type NextFunction, type Request, type Response } from "express";
import {
  deleteDocumentController,
  getDocumentChunksController,
  getDocumentController,
  getDocumentStatusController,
  listDocumentsController,
  processDocumentController,
  uploadDocumentController,
} from "../controllers/documents.controller";
import { env } from "../config/env";
import { createRateLimiter } from "../middleware/rateLimiter";
import { requireAuth } from "../middleware/requireAuth";
import { AppError } from "../utils/AppError";

const router = Router();

const parsePdfFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.documentMaxFileSizeBytes,
    files: 1,
    fields: 0,
    parts: 1,
  },
}).single("file");

function handlePdfUpload(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  parsePdfFile(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(
          new AppError(
            "The PDF exceeds the configured file-size limit",
            413,
            "FILE_TOO_LARGE"
          )
        );
        return;
      }

      next(
        new AppError(
          "Upload only one PDF file using the file field",
          400,
          "INVALID_MULTIPART_REQUEST"
        )
      );
      return;
    }

    if (error instanceof Error) {
      next(
        new AppError(
          "The multipart upload request is invalid",
          400,
          "INVALID_MULTIPART_REQUEST"
        )
      );
      return;
    }

    next(error);
  });
}

router.use(requireAuth);
if (env.nodeEnv !== "test") {
  router.use(
    createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: "docs" })
  );
}
router.post("/", handlePdfUpload, uploadDocumentController);
router.get("/", listDocumentsController);
router.post("/:id/process", processDocumentController);
router.get("/:id/status", getDocumentStatusController);
router.get("/:id/chunks", getDocumentChunksController);
router.get("/:id", getDocumentController);
router.delete("/:id", deleteDocumentController);

export { router as documentsRouter };
