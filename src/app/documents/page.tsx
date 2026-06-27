"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge, statusVariant } from "@/components/ui/badge";
import { formatCurrency, formatDate, formatFileSize } from "@/lib/utils/format";
import { Search, FileText, Upload, Filter, ChevronLeft, ChevronRight } from "lucide-react";
import { DOCUMENT_STATUSES, DOCUMENT_TYPES, TAX_YEAR } from "@/lib/constants";
import { cn } from "@/lib/utils/cn";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  ...DOCUMENT_STATUSES,
];

export default function DocumentsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["documents", { search, status, page }],
    queryFn: async () => {
      const params = new URLSearchParams({
        search,
        status,
        page: String(page),
        limit: "25",
        year: String(TAX_YEAR),
      });
      const res = await fetch(`/api/documents?${params}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const docs = data?.documents ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 25);

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Documents</h1>
          <p className="mt-0.5 text-sm text-zinc-500">{total} documents · Tax year {TAX_YEAR}</p>
        </div>
        <Link href="/upload">
          <Button>
            <Upload className="h-4 w-4" />
            Upload
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="mb-4 flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search documents…"
            className="pl-9"
          />
        </div>
        <div className="flex gap-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.value}
              onClick={() => { setStatus(s.value); setPage(1); }}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                status === s.value
                  ? "bg-blue-600 text-white"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-zinc-500">Loading…</div>
      ) : docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <FileText className="h-10 w-10 text-zinc-700 mb-3" />
          <p className="text-zinc-400">No documents found</p>
          <Link href="/upload" className="mt-3 text-sm text-blue-400 hover:text-blue-300">
            Upload your first document
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/50">
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Document</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Type</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Vendor/Client</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-zinc-500">Amount</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-zinc-500">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {docs.map(({ document: doc, extraction: ext }: any) => (
                <tr
                  key={doc.id}
                  className="hover:bg-zinc-900 transition-colors group"
                >
                  <td className="px-4 py-3">
                    <Link href={`/review/${doc.id}`} className="group-hover:text-blue-400 transition-colors">
                      <p className="font-medium text-zinc-300 truncate max-w-xs">{doc.originalFilename}</p>
                      <p className="text-xs text-zinc-600">{formatFileSize(doc.fileSize)}</p>
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-400">
                    {DOCUMENT_TYPES.find((t) => t.value === ext?.documentType)?.label ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{formatDate(ext?.date)}</td>
                  <td className="px-4 py-3 text-zinc-400 max-w-[150px] truncate">
                    {ext?.vendor || ext?.client || "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-zinc-300">
                    {ext?.grossAmount != null ? formatCurrency(ext.grossAmount, ext.currency) : "—"}
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">
                    {ext?.category ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant(doc.status)}>
                      {doc.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-zinc-500">
          <p>Showing {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total}</p>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
