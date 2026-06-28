"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Mail,
  RefreshCw,
  Trash2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Loader2,
  ExternalLink,
  Plug,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface Connector {
  id: string;
  type: "gmail" | "outlook";
  name: string;
  email: string;
  lastSyncedAt: string | null;
  createdAt: string | null;
}

interface SyncState {
  [id: string]: { loading: boolean; result?: { imported: number; duplicates: number; errors: number }; error?: string };
}

function ProviderIcon({ type }: { type: string }) {
  if (type === "gmail") {
    return (
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/20">
        <Mail className="h-4 w-4 text-red-400" />
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20">
      <Mail className="h-4 w-4 text-blue-400" />
    </div>
  );
}

function formatRelative(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const d = new Date(dateStr);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function ConnectorsPage() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [syncStates, setSyncStates] = useState<SyncState>({});
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Show toast from OAuth redirect
  useEffect(() => {
    const connected = searchParams.get("connected");
    const email = searchParams.get("email");
    const error = searchParams.get("error");

    if (connected && email) {
      setToast({ type: "success", message: `${decodeURIComponent(email)} connected successfully` });
      queryClient.invalidateQueries({ queryKey: ["connectors"] });
    } else if (error) {
      const messages: Record<string, string> = {
        cancelled: "Connection cancelled.",
        invalid_state: "Invalid OAuth state. Please try again.",
        token_exchange: "Failed to exchange token. Please try again.",
      };
      setToast({ type: "error", message: messages[error] ?? `OAuth error: ${error}` });
    }
  }, [searchParams, queryClient]);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  const { data, isLoading } = useQuery<{ connectors: Connector[] }>({
    queryKey: ["connectors"],
    queryFn: async () => {
      const res = await fetch("/api/connectors");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/connectors/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["connectors"] }),
  });

  async function handleSync(id: string) {
    setSyncStates((s) => ({ ...s, [id]: { loading: true } }));
    try {
      const res = await fetch(`/api/connectors/${id}/sync`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sync failed");
      setSyncStates((s) => ({ ...s, [id]: { loading: false, result: data.stats } }));
      queryClient.invalidateQueries({ queryKey: ["connectors"] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    } catch (err: any) {
      setSyncStates((s) => ({ ...s, [id]: { loading: false, error: err.message } }));
    }
  }

  const connectors = data?.connectors ?? [];
  const gmailCount = connectors.filter((c) => c.type === "gmail").length;
  const outlookCount = connectors.filter((c) => c.type === "outlook").length;

  return (
    <div className="p-8 max-w-3xl mx-auto">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg transition-all ${
            toast.type === "success"
              ? "border-emerald-800/50 bg-emerald-900/30 text-emerald-300"
              : "border-red-800/50 bg-red-900/30 text-red-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          {toast.message}
        </div>
      )}

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-100">Email Connectors</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Connect your email accounts to automatically import receipts, invoices, and statements.
          Klarna and PayPal receipts are picked up automatically.
        </p>
      </div>

      {/* Connected accounts */}
      <div className="mb-8">
        <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
          Connected accounts ({connectors.length})
        </h2>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
          </div>
        ) : connectors.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 rounded-xl border border-dashed border-zinc-700 text-center">
            <Plug className="h-8 w-8 text-zinc-600 mb-3" />
            <p className="text-sm text-zinc-400 font-medium">No accounts connected</p>
            <p className="text-xs text-zinc-600 mt-1">Add a Gmail or Hotmail account below</p>
          </div>
        ) : (
          <div className="space-y-3">
            {connectors.map((c) => {
              const sync = syncStates[c.id];
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4"
                >
                  <ProviderIcon type={c.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-zinc-200 truncate">{c.email}</p>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs text-zinc-500 capitalize">{c.type}</span>
                      <span className="text-xs text-zinc-600">·</span>
                      <span className="text-xs text-zinc-500">
                        Last sync: {formatRelative(c.lastSyncedAt)}
                      </span>
                    </div>
                    {sync?.result && (
                      <p className="text-xs text-emerald-400 mt-1">
                        Imported {sync.result.imported} new
                        {sync.result.duplicates > 0 && `, ${sync.result.duplicates} skipped (duplicates)`}
                        {sync.result.errors > 0 && `, ${sync.result.errors} errors`}
                      </p>
                    )}
                    {sync?.error && (
                      <p className="text-xs text-red-400 mt-1">{sync.error}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSync(c.id)}
                      disabled={sync?.loading}
                    >
                      <RefreshCw className={`h-3 w-3 ${sync?.loading ? "animate-spin" : ""}`} />
                      {sync?.loading ? "Syncing…" : "Sync now"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        if (confirm(`Remove ${c.email}?`)) deleteMutation.mutate(c.id);
                      }}
                      className="text-zinc-500 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add connection */}
      <div className="mb-8">
        <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
          Add account
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <a
            href="/api/connectors/google/auth"
            className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 hover:border-red-800/50 hover:bg-red-950/10 transition-colors group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/20 shrink-0">
              <Mail className="h-5 w-5 text-red-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-200 group-hover:text-zinc-100">Gmail</p>
              <p className="text-xs text-zinc-500">
                {gmailCount > 0 ? `${gmailCount} connected · Add another` : "Connect Google account"}
              </p>
            </div>
          </a>
          <a
            href="/api/connectors/microsoft/auth"
            className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 hover:border-blue-800/50 hover:bg-blue-950/10 transition-colors group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20 shrink-0">
              <Mail className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-200 group-hover:text-zinc-100">Hotmail / Outlook</p>
              <p className="text-xs text-zinc-500">
                {outlookCount > 0 ? `${outlookCount} connected · Add another` : "Connect Microsoft account"}
              </p>
            </div>
          </a>
        </div>
      </div>

      {/* Setup guide */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          Setup required before connecting
        </h2>

        <div className="space-y-5">
          {/* Google */}
          <div>
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
              Gmail (Google Cloud)
            </p>
            <ol className="space-y-1.5 text-xs text-zinc-500">
              <li>1. Go to <span className="text-zinc-400 font-mono">console.cloud.google.com</span> → Create project</li>
              <li>2. Enable <span className="text-zinc-400">Gmail API</span> in APIs &amp; Services</li>
              <li>3. Create OAuth 2.0 credentials (Web application)</li>
              <li>4. Add redirect URI: <code className="text-zinc-300 bg-zinc-800 px-1 py-0.5 rounded">{typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}/api/connectors/google/callback</code></li>
              <li>5. Add to <code className="text-zinc-300 bg-zinc-800 px-1 py-0.5 rounded">.env.local</code>:</li>
            </ol>
            <pre className="mt-2 rounded-lg bg-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
{`GOOGLE_CLIENT_ID=your_client_id
GOOGLE_CLIENT_SECRET=your_client_secret
APP_URL=http://localhost:3000`}
            </pre>
          </div>

          {/* Microsoft */}
          <div>
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
              Hotmail / Outlook (Azure)
            </p>
            <ol className="space-y-1.5 text-xs text-zinc-500">
              <li>1. Go to <span className="text-zinc-400 font-mono">portal.azure.com</span> → App registrations → New</li>
              <li>2. Set account type: <span className="text-zinc-400">Personal Microsoft accounts only</span></li>
              <li>3. Add redirect URI (Web): <code className="text-zinc-300 bg-zinc-800 px-1 py-0.5 rounded">{typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}/api/connectors/microsoft/callback</code></li>
              <li>4. Certificates &amp; secrets → New client secret</li>
              <li>5. Add to <code className="text-zinc-300 bg-zinc-800 px-1 py-0.5 rounded">.env.local</code>:</li>
            </ol>
            <pre className="mt-2 rounded-lg bg-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
{`MICROSOFT_CLIENT_ID=your_application_id
MICROSOFT_CLIENT_SECRET=your_client_secret`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
