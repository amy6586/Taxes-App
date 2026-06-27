"use client";

import { Sidebar } from "./sidebar";
import { useQuery } from "@tanstack/react-query";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const res = await fetch("/api/dashboard/stats?year=2025");
      if (!res.ok) return null;
      return res.json();
    },
    refetchInterval: 30_000,
  });

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100 overflow-hidden">
      <Sidebar reviewCount={stats?.documents?.review} />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
