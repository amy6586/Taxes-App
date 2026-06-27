"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import { CheckSquare, AlertTriangle, ArrowRight } from "lucide-react";
import { TAX_YEAR } from "@/lib/constants";

export default function ReviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["documents", { status: "review" }],
    queryFn: async () => {
      const res = await fetch(`/api/documents?status=review&year=${TAX_YEAR}&limit=100`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const docs = data?.documents ?? [];

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-100">Review Queue</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Review and approve AI-extracted data before it enters your reports.
        </p>
      </div>

      {isLoading ? (
        <div className="text-zinc-500 text-center py-20">Loading…</div>
      ) : docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CheckSquare className="h-10 w-10 text-emerald-500 mb-3" />
          <p className="text-lg font-medium text-zinc-300">All caught up!</p>
          <p className="text-sm text-zinc-500 mt-1">No documents pending review.</p>
          <Link href="/documents" className="mt-4 text-sm text-blue-400 hover:text-blue-300">
            View all documents
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map(({ document: doc, extraction: ext }: any) => (
            <Link
              key={doc.id}
              href={`/review/${doc.id}`}
              className="flex items-center gap-4 rounded-xl border border-amber-800/30 bg-amber-900/10 p-4 hover:bg-amber-900/20 transition-colors"
            >
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-300 truncate">{doc.originalFilename}</p>
                <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
                  {ext?.vendor && <span>{ext.vendor}</span>}
                  {ext?.date && <span>{formatDate(ext.date)}</span>}
                  {ext?.grossAmount != null && (
                    <span className="text-zinc-300 font-medium">
                      {formatCurrency(ext.grossAmount, ext.currency)}
                    </span>
                  )}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-zinc-500 shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
