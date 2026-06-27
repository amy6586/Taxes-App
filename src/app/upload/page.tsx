"use client";

import { useState, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Upload, File, X, CheckCircle, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { formatFileSize } from "@/lib/utils/format";
import Link from "next/link";

interface UploadFile {
  file: File;
  status: "pending" | "uploading" | "done" | "error" | "duplicate";
  result?: { id: string; isDuplicate: boolean; duplicateOf?: string };
  error?: string;
}

const ACCEPTED = [".pdf", ".png", ".jpg", ".jpeg", ".csv", ".xlsx"];

export default function UploadPage() {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const addFiles = useCallback((incoming: File[]) => {
    const valid = incoming.filter((f) => {
      const ext = "." + f.name.split(".").pop()?.toLowerCase();
      return ACCEPTED.includes(ext);
    });
    setFiles((prev) => [
      ...prev,
      ...valid.map((f) => ({ file: f, status: "pending" as const })),
    ]);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      addFiles(Array.from(e.dataTransfer.files));
    },
    [addFiles]
  );

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function uploadAll() {
    const pending = files.filter((f) => f.status === "pending");
    if (!pending.length) return;

    // Upload in batches of 5
    const batches: UploadFile[][] = [];
    for (let i = 0; i < pending.length; i += 5) {
      batches.push(pending.slice(i, i + 5));
    }

    for (const batch of batches) {
      setFiles((prev) =>
        prev.map((f) =>
          batch.includes(f) ? { ...f, status: "uploading" } : f
        )
      );

      const formData = new FormData();
      batch.forEach((uf) => formData.append("files", uf.file));

      try {
        const res = await fetch("/api/documents/upload", {
          method: "POST",
          body: formData,
        });
        const json = await res.json();

        if (!res.ok) throw new Error(json.error || "Upload failed");

        const results: any[] = json.uploaded;
        setFiles((prev) =>
          prev.map((f) => {
            const match = results.find((r) => r.filename === f.file.name);
            if (!match || !batch.includes(f)) return f;
            return {
              ...f,
              status: match.isDuplicate ? "duplicate" : "done",
              result: match,
            };
          })
        );
      } catch (err: any) {
        setFiles((prev) =>
          prev.map((f) =>
            batch.includes(f) ? { ...f, status: "error", error: err.message } : f
          )
        );
      }
    }

    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    queryClient.invalidateQueries({ queryKey: ["documents"] });
  }

  const pendingCount = files.filter((f) => f.status === "pending").length;
  const doneCount = files.filter((f) => f.status === "done" || f.status === "duplicate").length;

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-100">Upload Documents</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Upload invoices, receipts, bank statements, and other tax-relevant documents.
          Supported: PDF, PNG, JPG, CSV, XLSX
        </p>
      </div>

      {/* Drop Zone */}
      <div
        className={cn(
          "relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-12 transition-colors cursor-pointer",
          isDragging
            ? "border-blue-500 bg-blue-500/5"
            : "border-zinc-700 hover:border-zinc-600 hover:bg-zinc-900"
        )}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          multiple
          accept={ACCEPTED.join(",")}
          onChange={(e) => addFiles(Array.from(e.target.files || []))}
        />
        <Upload className={cn("h-10 w-10 mb-4", isDragging ? "text-blue-400" : "text-zinc-600")} />
        <p className="text-base font-medium text-zinc-300">
          {isDragging ? "Drop files here" : "Drag & drop files here"}
        </p>
        <p className="mt-1 text-sm text-zinc-500">or click to browse</p>
        <p className="mt-3 text-xs text-zinc-600">PDF, PNG, JPG, CSV, XLSX</p>
      </div>

      {/* File List */}
      {files.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-zinc-300">
              {files.length} file{files.length !== 1 ? "s" : ""} selected
            </p>
            <div className="flex gap-2">
              {pendingCount > 0 && (
                <Button onClick={uploadAll}>
                  <Upload className="h-4 w-4" />
                  Upload {pendingCount} file{pendingCount !== 1 ? "s" : ""}
                </Button>
              )}
              {doneCount > 0 && (
                <Link href="/documents">
                  <Button variant="outline">View Documents</Button>
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {files.map((uf, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 p-3"
              >
                <File className="h-5 w-5 shrink-0 text-zinc-500" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-zinc-300 truncate">{uf.file.name}</p>
                  <p className="text-xs text-zinc-600">{formatFileSize(uf.file.size)}</p>
                  {uf.result?.isDuplicate && (
                    <p className="text-xs text-amber-500 mt-0.5">
                      Possible duplicate of: {uf.result.duplicateOf}
                    </p>
                  )}
                  {uf.error && <p className="text-xs text-red-400 mt-0.5">{uf.error}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {uf.status === "uploading" && (
                    <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                  )}
                  {uf.status === "done" && (
                    <CheckCircle className="h-4 w-4 text-emerald-400" />
                  )}
                  {uf.status === "duplicate" && (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  {uf.status === "error" && (
                    <X className="h-4 w-4 text-red-400" />
                  )}
                  {(uf.status === "pending" || uf.status === "error") && (
                    <button
                      onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                      className="text-zinc-600 hover:text-zinc-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Instructions */}
      <div className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h3 className="text-sm font-medium text-zinc-300 mb-3">What happens next?</h3>
        <ol className="space-y-2 text-sm text-zinc-500">
          <li className="flex gap-2">
            <span className="text-blue-400 font-medium">1.</span>
            Files are stored securely in your local TaxBox storage.
          </li>
          <li className="flex gap-2">
            <span className="text-blue-400 font-medium">2.</span>
            AI extraction runs automatically — detecting type, amount, vendor, date, and category.
          </li>
          <li className="flex gap-2">
            <span className="text-blue-400 font-medium">3.</span>
            You review each extraction, correct any errors, and approve.
          </li>
          <li className="flex gap-2">
            <span className="text-blue-400 font-medium">4.</span>
            Approved documents appear in your reports and can be exported.
          </li>
        </ol>
      </div>
    </div>
  );
}
