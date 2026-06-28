import { db } from "@/lib/db";
import { document } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createHash } from "crypto";
import path from "path";
import fs from "fs/promises";
import { generateId } from "@/lib/utils/id";
import { extractDocument } from "./extraction";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "documents");

export interface AttachmentImport {
  userId: string;
  sourceId: string;
  filename: string;
  mimeType: string;
  content: Buffer;
  emailDate: Date;
  emailSubject: string;
  emailFrom: string;
  messageId: string;
  apiKey?: string;
}

export async function importAttachment(
  params: AttachmentImport
): Promise<"imported" | "duplicate" | "skipped"> {
  const {
    userId, sourceId, filename, mimeType, content,
    emailDate, emailSubject, emailFrom, messageId, apiKey,
  } = params;

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const hash = createHash("sha256").update(content).digest("hex");

  const existing = await db
    .select({ id: document.id })
    .from(document)
    .where(eq(document.fileHash, hash))
    .limit(1);

  if (existing.length) return "duplicate";

  const ext = path.extname(filename) || guessExtension(mimeType);
  const id = generateId("doc");
  const storedFilename = `${id}${ext}`;
  const filePath = path.join(UPLOAD_DIR, storedFilename);

  await fs.writeFile(filePath, content);

  await db.insert(document).values({
    id,
    userId,
    sourceId,
    originalFilename: filename,
    storedFilename,
    filePath,
    fileSize: content.length,
    mimeType,
    fileHash: hash,
    sourceRef: messageId,
    sourceMetadata: JSON.stringify({ emailSubject, emailFrom, messageId, emailDate: emailDate.toISOString() }),
    status: "pending",
    isDuplicate: false,
    year: emailDate.getFullYear(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  if (apiKey) {
    extractDocument(id, apiKey).catch((err) =>
      console.error(`Extraction failed for ${id}:`, err.message)
    );
  }

  return "imported";
}

function guessExtension(mimeType: string): string {
  const map: Record<string, string> = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
  };
  return map[mimeType.toLowerCase()] || ".bin";
}

export const SUPPORTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

export const SUPPORTED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp"]);

export function isSupportedAttachment(filename: string, mimeType: string): boolean {
  if (SUPPORTED_MIME_TYPES.has(mimeType.toLowerCase())) return true;
  const ext = (filename.toLowerCase().match(/\.[^.]+$/) ?? [""])[0];
  return SUPPORTED_EXTENSIONS.has(ext);
}
