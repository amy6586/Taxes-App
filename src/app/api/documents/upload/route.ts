import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { document } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { generateId } from "@/lib/utils/id";
import { createHash } from "crypto";
import path from "path";
import fs from "fs/promises";
import { extractDocument } from "@/lib/services/extraction";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "documents");

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const formData = await req.formData();
  const files = formData.getAll("files") as File[];

  if (!files.length) return NextResponse.json({ error: "No files provided" }, { status: 400 });

  const results = await Promise.all(
    files.map(async (file) => {
      const buffer = Buffer.from(await file.arrayBuffer());
      const hash = createHash("sha256").update(buffer).digest("hex");
      const ext = path.extname(file.name);
      const id = generateId("doc");

      // Check for duplicate by hash
      const existing = await db
        .select({ id: document.id, originalFilename: document.originalFilename })
        .from(document)
        .where(eq(document.fileHash, hash))
        .limit(1);

      const storedFilename = `${id}${ext}`;
      const filePath = path.join(UPLOAD_DIR, storedFilename);
      await fs.writeFile(filePath, buffer);

      const year = new Date().getFullYear();

      await db.insert(document).values({
        id,
        userId: session.user.id,
        originalFilename: file.name,
        storedFilename,
        filePath,
        fileSize: buffer.length,
        mimeType: file.type || guessMimeType(ext),
        fileHash: hash,
        status: "pending",
        isDuplicate: existing.length > 0,
        duplicateOfId: existing[0]?.id ?? null,
        year,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Auto-trigger extraction if API key is available
      const apiKey = req.headers.get("x-anthropic-key") || process.env.ANTHROPIC_API_KEY;
      if (apiKey) {
        extractDocument(id, apiKey).catch((err) =>
          console.error(`Extraction failed for ${id}:`, err.message)
        );
      }

      return {
        id,
        filename: file.name,
        isDuplicate: existing.length > 0,
        duplicateOf: existing[0]?.originalFilename,
        extracting: !!apiKey,
      };
    })
  );

  return NextResponse.json({ uploaded: results });
}

function guessMimeType(ext: string): string {
  const map: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".csv": "text/csv",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
  return map[ext.toLowerCase()] || "application/octet-stream";
}
