"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardValue } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils/format";
import { TAX_YEAR, EXPENSE_CATEGORIES } from "@/lib/constants";
import { Download, FileSpreadsheet } from "lucide-react";

export default function ReportsPage() {
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", TAX_YEAR],
    queryFn: async () => {
      const res = await fetch(`/api/dashboard/stats?year=${TAX_YEAR}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  async function exportCSV() {
    const res = await fetch(`/api/export?format=csv&year=${TAX_YEAR}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taxbox-${TAX_YEAR}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Reports</h1>
          <p className="mt-1 text-sm text-zinc-500">Tax year {TAX_YEAR} summary</p>
        </div>
        <Button onClick={exportCSV} variant="outline">
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-8">
        <Card>
          <CardTitle>Total Revenue</CardTitle>
          <CardValue className="mt-2 text-emerald-400">
            {formatCurrency(stats?.financials?.totalRevenue ?? 0)}
          </CardValue>
        </Card>
        <Card>
          <CardTitle>Total Expenses</CardTitle>
          <CardValue className="mt-2 text-red-400">
            {formatCurrency(stats?.financials?.totalExpenses ?? 0)}
          </CardValue>
        </Card>
        <Card>
          <CardTitle>Net Profit</CardTitle>
          <CardValue className="mt-2 text-blue-400">
            {formatCurrency(stats?.financials?.estimatedProfit ?? 0)}
          </CardValue>
        </Card>
      </div>

      <div className="rounded-xl border border-zinc-800 overflow-hidden">
        <div className="px-4 py-3 bg-zinc-900/50 border-b border-zinc-800">
          <h2 className="text-sm font-medium text-zinc-300">Expenses by Category</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800">
              <th className="px-4 py-2 text-left text-xs text-zinc-500">Category</th>
              <th className="px-4 py-2 text-right text-xs text-zinc-500">Amount</th>
              <th className="px-4 py-2 text-right text-xs text-zinc-500">Documents</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(stats?.categoryBreakdown ?? []).map((cat: any) => (
              <tr key={cat.category} className="hover:bg-zinc-900">
                <td className="px-4 py-2 text-zinc-300">
                  {EXPENSE_CATEGORIES.find((c) => c.value === cat.category)?.label ?? cat.category ?? "Unknown"}
                </td>
                <td className="px-4 py-2 text-right text-zinc-300 font-medium">
                  {formatCurrency(Math.abs(cat.total))}
                </td>
                <td className="px-4 py-2 text-right text-zinc-500">{cat.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
