"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, statusVariant } from "@/components/ui/badge";
import { formatCurrency, formatDate, formatConfidence } from "@/lib/utils/format";
import {
  EXPENSE_CATEGORIES,
  DOCUMENT_TYPES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from "@/lib/constants";

// ─── Types ───────────────────────────────────────────────────────────────────

interface DocWithExtraction {
  document: {
    id: string;
    originalFilename: string;
    mimeType: string | null;
    status: string;
    fileSize: number | null;
    year: number | null;
    createdAt: string | null;
    isDuplicate: boolean;
  };
  extraction: {
    documentType: string | null;
    documentTypeConfidence: number | null;
    date: string | null;
    invoiceNumber: string | null;
    vendor: string | null;
    client: string | null;
    grossAmount: number | null;
    netAmount: number | null;
    vatAmount: number | null;
    vatRate: number | null;
    currency: string | null;
    paymentStatus: string | null;
    paymentMethod: string | null;
    category: string | null;
    subcategory: string | null;
    categoryConfidence: number | null;
    confidence: number | null;
    warnings: string | null;
    reasoning: string | null;
  } | null;
}

// ─── Field Components ─────────────────────────────────────────────────────────

function FieldRow({
  label,
  value,
  confidence,
}: {
  label: string;
  value: React.ReactNode;
  confidence?: number | null;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-zinc-800 last:border-0">
      <span className="text-xs text-zinc-500 w-36 shrink-0 pt-0.5">{label}</span>
      <div className="flex-1 flex items-center justify-between gap-2">
        <span className="text-sm text-zinc-200">{value ?? "—"}</span>
        {confidence != null && (
          <span
            className={`text-xs font-medium ${
              confidence >= 0.9
                ? "text-emerald-400"
                : confidence >= 0.7
                ? "text-amber-400"
                : "text-red-400"
            }`}
          >
            {Math.round(confidence * 100)}%
          </span>
        )}
      </div>
    </div>
  );
}

function EditableField({
  label,
  name,
  value,
  type = "text",
  options,
  onChange,
}: {
  label: string;
  name: string;
  value: string | number | null | undefined;
  type?: "text" | "number" | "date" | "select";
  options?: { value: string; label: string }[];
  onChange: (name: string, value: string | number | null) => void;
}) {
  const inputClass =
    "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

  return (
    <div className="flex items-center gap-4 py-2">
      <label className="text-xs text-zinc-500 w-36 shrink-0">{label}</label>
      <div className="flex-1">
        {type === "select" && options ? (
          <select
            className={inputClass}
            value={value ?? ""}
            onChange={(e) => onChange(name, e.target.value || null)}
          >
            <option value="">— Not set —</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            type={type}
            className={inputClass}
            value={value ?? ""}
            step={type === "number" ? "0.01" : undefined}
            onChange={(e) => {
              const v = e.target.value;
              if (type === "number") {
                onChange(name, v === "" ? null : parseFloat(v));
              } else {
                onChange(name, v || null);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

// ─── Document Viewer ──────────────────────────────────────────────────────────

function DocumentViewer({ id, mimeType }: { id: string; mimeType: string | null }) {
  const url = `/api/documents/${id}/file`;
  const isImage = mimeType?.startsWith("image/");
  const isPdf = mimeType === "application/pdf";

  if (isPdf) {
    return (
      <iframe
        src={url}
        className="w-full h-full rounded-lg border border-zinc-800"
        title="Document preview"
      />
    );
  }
  if (isImage) {
    return (
      <div className="w-full h-full flex items-center justify-center overflow-auto bg-zinc-900 rounded-lg border border-zinc-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Document" className="max-w-full max-h-full object-contain" />
      </div>
    );
  }
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-zinc-900 rounded-lg border border-zinc-800">
      <Info className="h-8 w-8 text-zinc-600" />
      <p className="text-sm text-zinc-500">Preview not available for this file type</p>
      <a
        href={url}
        download
        className="text-sm text-blue-400 hover:text-blue-300 underline"
      >
        Download file
      </a>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ReviewDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = params.id as string;

  const [editMode, setEditMode] = useState(false);
  const [fields, setFields] = useState<Record<string, any>>({});
  const [showReasoning, setShowReasoning] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<DocWithExtraction>({
    queryKey: ["document", id],
    queryFn: async () => {
      const res = await fetch(`/api/documents/${id}`);
      if (!res.ok) throw new Error("Failed to load document");
      return res.json();
    },
    refetchInterval: (query) => {
      const status = query.state.data?.document?.status;
      return status === "extracting" ? 2000 : false;
    },
  });

  const doc = data?.document;
  const ext = data?.extraction;

  // Sync editable fields when extraction loads
  useEffect(() => {
    if (ext) {
      setFields({
        documentType: ext.documentType ?? "",
        date: ext.date ?? "",
        invoiceNumber: ext.invoiceNumber ?? "",
        vendor: ext.vendor ?? "",
        client: ext.client ?? "",
        grossAmount: ext.grossAmount ?? "",
        netAmount: ext.netAmount ?? "",
        vatAmount: ext.vatAmount ?? "",
        vatRate: ext.vatRate ?? "",
        currency: ext.currency ?? "EUR",
        paymentStatus: ext.paymentStatus ?? "",
        paymentMethod: ext.paymentMethod ?? "",
        category: ext.category ?? "",
        subcategory: ext.subcategory ?? "",
      });
    }
  }, [ext]);

  const handleFieldChange = useCallback((name: string, value: string | number | null) => {
    setFields((prev) => ({ ...prev, [name]: value }));
  }, []);

  const saveMutation = useMutation({
    mutationFn: async (payload: Record<string, any>) => {
      const res = await fetch(`/api/extractions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Save failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["document", id] });
      setEditMode(false);
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (status: "approved" | "rejected") => {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Status update failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      router.push("/review");
    },
  });

  const reextractMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: id }),
      });
      if (!res.ok) throw new Error("Re-extraction failed");
    },
    onSuccess: () => {
      refetch();
    },
  });

  const handleSave = () => {
    const numericFields = ["grossAmount", "netAmount", "vatAmount", "vatRate"];
    const payload: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (numericFields.includes(k)) {
        payload[k] = v === "" || v == null ? null : Number(v);
      } else {
        payload[k] = v === "" ? null : v;
      }
    }
    saveMutation.mutate(payload);
  };

  const warnings: string[] = (() => {
    try {
      return JSON.parse(ext?.warnings ?? "[]");
    } catch {
      return [];
    }
  })();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full py-40">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="p-8 text-center text-zinc-500">
        Document not found.{" "}
        <Link href="/review" className="text-blue-400 hover:text-blue-300">
          Back to review queue
        </Link>
      </div>
    );
  }

  const isExtracting = doc.status === "extracting";

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/review"
            className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-zinc-200 truncate max-w-sm">
              {doc.originalFilename}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <Badge className={statusVariant(doc.status)}>{doc.status}</Badge>
              {doc.isDuplicate && (
                <Badge className="bg-orange-900/30 text-orange-400 border border-orange-800/40">
                  duplicate
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {editMode ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditMode(false)}
                disabled={saveMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                Save changes
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => reextractMutation.mutate()}
                disabled={reextractMutation.isPending || isExtracting}
              >
                <RefreshCw
                  className={`h-3 w-3 ${isExtracting || reextractMutation.isPending ? "animate-spin" : ""}`}
                />
                Re-extract
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditMode(true)}
                disabled={isExtracting}
              >
                Edit fields
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => statusMutation.mutate("rejected")}
                disabled={statusMutation.isPending}
              >
                <XCircle className="h-3 w-3" />
                Reject
              </Button>
              <Button
                variant="success"
                size="sm"
                onClick={() => statusMutation.mutate("approved")}
                disabled={statusMutation.isPending || isExtracting}
              >
                <CheckCircle className="h-3 w-3" />
                Approve
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Body: two-panel layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: document preview */}
        <div className="w-1/2 border-r border-zinc-800 p-4">
          <DocumentViewer id={id} mimeType={doc.mimeType} />
        </div>

        {/* Right: extracted data */}
        <div className="w-1/2 overflow-y-auto px-6 py-4">
          {isExtracting ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
              <p className="text-sm text-zinc-300 font-medium">Extracting data…</p>
              <p className="text-xs text-zinc-500">Claude is analyzing this document. This usually takes 10–30 seconds.</p>
            </div>
          ) : !ext ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
              <AlertTriangle className="h-8 w-8 text-amber-400" />
              <p className="text-sm text-zinc-300 font-medium">No extraction data</p>
              <p className="text-xs text-zinc-500">Click Re-extract to analyze this document.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Warnings */}
              {warnings.length > 0 && (
                <div className="rounded-lg border border-amber-800/40 bg-amber-900/10 p-3 space-y-1">
                  {warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-amber-300">
                      <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0 text-amber-400" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Confidence */}
              {ext.confidence != null && (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-zinc-500">Overall confidence</span>
                  <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ext.confidence >= 0.9
                          ? "bg-emerald-500"
                          : ext.confidence >= 0.7
                          ? "bg-amber-500"
                          : "bg-red-500"
                      }`}
                      style={{ width: `${Math.round(ext.confidence * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      ext.confidence >= 0.9
                        ? "text-emerald-400"
                        : ext.confidence >= 0.7
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                  >
                    {formatConfidence(ext.confidence)}
                  </span>
                </div>
              )}

              {/* Fields — view or edit mode */}
              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  Document
                </h2>
                {editMode ? (
                  <div className="space-y-1">
                    <EditableField
                      label="Type"
                      name="documentType"
                      value={fields.documentType}
                      type="select"
                      options={DOCUMENT_TYPES as unknown as { value: string; label: string }[]}
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Date"
                      name="date"
                      value={fields.date}
                      type="date"
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Invoice #"
                      name="invoiceNumber"
                      value={fields.invoiceNumber}
                      onChange={handleFieldChange}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldRow
                      label="Type"
                      value={
                        DOCUMENT_TYPES.find((t) => t.value === ext.documentType)?.label ??
                        ext.documentType
                      }
                      confidence={ext.documentTypeConfidence}
                    />
                    <FieldRow label="Date" value={formatDate(ext.date)} />
                    <FieldRow label="Invoice #" value={ext.invoiceNumber} />
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  Parties
                </h2>
                {editMode ? (
                  <div className="space-y-1">
                    <EditableField
                      label="Vendor"
                      name="vendor"
                      value={fields.vendor}
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Client"
                      name="client"
                      value={fields.client}
                      onChange={handleFieldChange}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldRow label="Vendor" value={ext.vendor} />
                    <FieldRow label="Client" value={ext.client} />
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  Amounts
                </h2>
                {editMode ? (
                  <div className="space-y-1">
                    <EditableField
                      label="Currency"
                      name="currency"
                      value={fields.currency}
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Gross amount"
                      name="grossAmount"
                      value={fields.grossAmount}
                      type="number"
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Net amount"
                      name="netAmount"
                      value={fields.netAmount}
                      type="number"
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="VAT amount"
                      name="vatAmount"
                      value={fields.vatAmount}
                      type="number"
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="VAT rate (%)"
                      name="vatRate"
                      value={fields.vatRate}
                      type="number"
                      onChange={handleFieldChange}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldRow
                      label="Gross"
                      value={formatCurrency(ext.grossAmount, ext.currency ?? "EUR")}
                    />
                    <FieldRow
                      label="Net"
                      value={formatCurrency(ext.netAmount, ext.currency ?? "EUR")}
                    />
                    <FieldRow
                      label="VAT"
                      value={
                        ext.vatAmount != null
                          ? `${formatCurrency(ext.vatAmount, ext.currency ?? "EUR")}${ext.vatRate != null ? ` (${ext.vatRate}%)` : ""}`
                          : null
                      }
                    />
                    <FieldRow label="Currency" value={ext.currency} />
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  Payment
                </h2>
                {editMode ? (
                  <div className="space-y-1">
                    <EditableField
                      label="Status"
                      name="paymentStatus"
                      value={fields.paymentStatus}
                      type="select"
                      options={PAYMENT_STATUSES as unknown as { value: string; label: string }[]}
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Method"
                      name="paymentMethod"
                      value={fields.paymentMethod}
                      type="select"
                      options={PAYMENT_METHODS as unknown as { value: string; label: string }[]}
                      onChange={handleFieldChange}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldRow label="Status" value={ext.paymentStatus} />
                    <FieldRow label="Method" value={ext.paymentMethod} />
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  Category
                </h2>
                {editMode ? (
                  <div className="space-y-1">
                    <EditableField
                      label="Category"
                      name="category"
                      value={fields.category}
                      type="select"
                      options={EXPENSE_CATEGORIES as unknown as { value: string; label: string }[]}
                      onChange={handleFieldChange}
                    />
                    <EditableField
                      label="Subcategory"
                      name="subcategory"
                      value={fields.subcategory}
                      onChange={handleFieldChange}
                    />
                  </div>
                ) : (
                  <div>
                    <FieldRow
                      label="Category"
                      value={
                        EXPENSE_CATEGORIES.find((c) => c.value === ext.category)?.label ??
                        ext.category
                      }
                      confidence={ext.categoryConfidence}
                    />
                    <FieldRow label="Subcategory" value={ext.subcategory} />
                  </div>
                )}
              </div>

              {/* Reasoning (collapsible) */}
              {ext.reasoning && (
                <div className="rounded-lg border border-zinc-800 overflow-hidden">
                  <button
                    className="w-full flex items-center justify-between px-4 py-3 text-xs text-zinc-400 hover:bg-zinc-800/50 transition-colors"
                    onClick={() => setShowReasoning((v) => !v)}
                  >
                    <span className="font-medium">AI reasoning</span>
                    {showReasoning ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {showReasoning && (
                    <div className="px-4 pb-4 text-xs text-zinc-400 leading-relaxed border-t border-zinc-800 pt-3">
                      {ext.reasoning}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
