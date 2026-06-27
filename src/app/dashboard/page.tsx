"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardValue } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils/format";
import { TAX_YEAR, EXPENSE_CATEGORIES } from "@/lib/constants";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  FileText,
  Clock,
  CheckCircle,
  AlertTriangle,
  Copy,
  ArrowRight,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const CHART_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#6366f1",
];

export default function DashboardPage() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["dashboard-stats", TAX_YEAR],
    queryFn: async () => {
      const res = await fetch(`/api/dashboard/stats?year=${TAX_YEAR}`);
      if (!res.ok) throw new Error("Failed to load stats");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-zinc-500">Loading dashboard…</div>
      </div>
    );
  }

  const hasData = stats && stats.documents.total > 0;

  // Build monthly chart data (all 12 months)
  const monthlyData = Array.from({ length: 12 }, (_, i) => {
    const month = `${TAX_YEAR}-${String(i + 1).padStart(2, "0")}`;
    const label = new Date(TAX_YEAR, i, 1).toLocaleString("de-DE", { month: "short" });
    const revenue = stats?.monthly
      ?.filter((m: any) => m.month === month && m.documentType === "income_invoice")
      .reduce((s: number, m: any) => s + (m.total ?? 0), 0) ?? 0;
    const expenses = stats?.monthly
      ?.filter((m: any) => m.month === month && m.documentType === "expense_receipt")
      .reduce((s: number, m: any) => s + (m.total ?? 0), 0) ?? 0;
    return { month: label, revenue, expenses };
  });

  // Category breakdown for pie
  const categoryData = (stats?.categoryBreakdown ?? [])
    .filter((c: any) => c.total > 0)
    .map((c: any) => ({
      name: EXPENSE_CATEGORIES.find((cat) => cat.value === c.category)?.label ?? c.category ?? "Unknown",
      value: Math.abs(c.total),
    }))
    .sort((a: any, b: any) => b.value - a.value)
    .slice(0, 8);

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Dashboard</h1>
          <p className="mt-0.5 text-sm text-zinc-500">Tax year {TAX_YEAR} · Kleinunternehmer</p>
        </div>
        <Link href="/upload">
          <Button>
            <Upload className="h-4 w-4" />
            Upload Documents
          </Button>
        </Link>
      </div>

      {!hasData && (
        <div className="mb-8 rounded-xl border border-dashed border-zinc-700 p-12 text-center">
          <FileText className="mx-auto h-12 w-12 text-zinc-600 mb-4" />
          <h2 className="text-lg font-medium text-zinc-300 mb-2">No documents yet</h2>
          <p className="text-sm text-zinc-500 mb-6">
            Upload your invoices, receipts, and statements to get started.
          </p>
          <Link href="/upload">
            <Button>
              <Upload className="h-4 w-4" />
              Upload Documents
            </Button>
          </Link>
        </div>
      )}

      {/* Financial KPIs */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <Card>
          <CardHeader>
            <CardTitle>Total Revenue</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardValue className="text-emerald-400">
            {formatCurrency(stats?.financials?.totalRevenue ?? 0)}
          </CardValue>
          <p className="mt-1 text-xs text-zinc-500">From approved income invoices</p>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Total Expenses</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardValue className="text-red-400">
            {formatCurrency(stats?.financials?.totalExpenses ?? 0)}
          </CardValue>
          <p className="mt-1 text-xs text-zinc-500">From approved expense receipts</p>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estimated Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardValue className={stats?.financials?.estimatedProfit >= 0 ? "text-blue-400" : "text-red-400"}>
            {formatCurrency(stats?.financials?.estimatedProfit ?? 0)}
          </CardValue>
          <p className="mt-1 text-xs text-zinc-500">Revenue minus expenses</p>
        </Card>
      </div>

      {/* Document Status */}
      <div className="grid grid-cols-5 gap-3 mb-6">
        {[
          { label: "Total", value: stats?.documents?.total ?? 0, icon: FileText, color: "text-zinc-300" },
          { label: "Pending", value: stats?.documents?.pending ?? 0, icon: Clock, color: "text-zinc-400" },
          { label: "Needs Review", value: stats?.documents?.review ?? 0, icon: AlertTriangle, color: "text-amber-400", href: "/review" },
          { label: "Approved", value: stats?.documents?.approved ?? 0, icon: CheckCircle, color: "text-emerald-400" },
          { label: "Duplicates", value: stats?.duplicates ?? 0, icon: Copy, color: "text-purple-400" },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-zinc-500">{item.label}</span>
              <item.icon className={`h-4 w-4 ${item.color}`} />
            </div>
            <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
            {item.href && item.value > 0 && (
              <Link href={item.href} className="mt-2 flex items-center gap-1 text-xs text-amber-500 hover:text-amber-400">
                Review now <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {/* Monthly Revenue vs Expenses */}
        <div className="col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Revenue & Expenses</CardTitle>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />Revenue</span>
                <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-red-500" />Expenses</span>
              </div>
            </CardHeader>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthlyData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `€${v}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#18181b", border: "1px solid #3f3f46", borderRadius: "8px", fontSize: "12px" }}
                  formatter={(v: any) => formatCurrency(v as number)}
                />
                <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Category Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Expense Categories</CardTitle>
          </CardHeader>
          {categoryData.length > 0 ? (
            <div className="space-y-2">
              {categoryData.slice(0, 6).map((cat: any, i: number) => (
                <div key={cat.name} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                    />
                    <span className="text-xs text-zinc-400 truncate">{cat.name}</span>
                  </div>
                  <span className="text-xs font-medium text-zinc-300 shrink-0">
                    {formatCurrency(cat.value)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-600">No expense data yet</p>
          )}
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">Quick Actions</h3>
          <div className="space-y-2">
            <Link href="/upload" className="flex items-center justify-between rounded-lg p-2 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors">
              <span>Upload documents</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/review" className="flex items-center justify-between rounded-lg p-2 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors">
              <span>Review pending</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/reports" className="flex items-center justify-between rounded-lg p-2 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors">
              <span>Export reports</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/chat" className="flex items-center justify-between rounded-lg p-2 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors">
              <span>Ask AI assistant</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        <Card className="p-4 col-span-2">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">Tax Year {TAX_YEAR} Status</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Documents uploaded", done: (stats?.documents?.total ?? 0) > 0 },
              { label: "Extraction complete", done: (stats?.documents?.review ?? 0) > 0 || (stats?.documents?.approved ?? 0) > 0 },
              { label: "All documents reviewed", done: (stats?.documents?.review ?? 0) === 0 && (stats?.documents?.approved ?? 0) > 0 },
              { label: "Reports exported", done: false },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-sm">
                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-xs ${item.done ? "bg-emerald-900/50 text-emerald-400" : "bg-zinc-800 text-zinc-600"}`}>
                  {item.done ? "✓" : "·"}
                </span>
                <span className={item.done ? "text-zinc-300" : "text-zinc-500"}>{item.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
