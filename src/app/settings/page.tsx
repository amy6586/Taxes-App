"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Key, Database, Mail, FolderOpen, Save } from "lucide-react";

export default function SettingsPage() {
  const [anthropicKey, setAnthropicKey] = useState(
    typeof window !== "undefined" ? localStorage.getItem("anthropic_key") ?? "" : ""
  );
  const [saved, setSaved] = useState(false);

  function saveKey() {
    localStorage.setItem("anthropic_key", anthropicKey);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-100">Settings</h1>
        <p className="mt-1 text-sm text-zinc-500">Configure TaxBox DE</p>
      </div>

      <div className="space-y-4">
        {/* API Key */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <Key className="h-5 w-5 text-blue-400" />
            <h2 className="text-sm font-medium text-zinc-300">Claude API Key</h2>
          </div>
          <p className="text-xs text-zinc-500 mb-3">
            Used for AI document extraction. Get yours at console.anthropic.com.
            Stored locally in your browser.
          </p>
          <div className="flex gap-2">
            <Input
              type="password"
              value={anthropicKey}
              onChange={(e) => setAnthropicKey(e.target.value)}
              placeholder="sk-ant-…"
              className="flex-1 font-mono text-xs"
            />
            <Button onClick={saveKey} variant={saved ? "success" : "default"}>
              <Save className="h-4 w-4" />
              {saved ? "Saved!" : "Save"}
            </Button>
          </div>
        </Card>

        {/* Storage */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <Database className="h-5 w-5 text-emerald-400" />
            <h2 className="text-sm font-medium text-zinc-300">Storage</h2>
          </div>
          <div className="space-y-2 text-sm text-zinc-400">
            <div className="flex justify-between">
              <span>Database</span>
              <span className="text-zinc-300 font-mono text-xs">data/taxbox.db</span>
            </div>
            <div className="flex justify-between">
              <span>Documents</span>
              <span className="text-zinc-300 font-mono text-xs">data/documents/</span>
            </div>
          </div>
        </Card>

        {/* Connectors coming soon */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <Mail className="h-5 w-5 text-purple-400" />
            <h2 className="text-sm font-medium text-zinc-300">Connectors</h2>
          </div>
          <div className="space-y-2">
            {[
              { name: "Gmail", icon: Mail, status: "Coming soon" },
              { name: "Google Drive", icon: FolderOpen, status: "Coming soon" },
              { name: "Dropbox", icon: FolderOpen, status: "Coming soon" },
            ].map((c) => (
              <div key={c.name} className="flex items-center justify-between rounded-lg border border-zinc-800 p-3">
                <div className="flex items-center gap-2">
                  <c.icon className="h-4 w-4 text-zinc-500" />
                  <span className="text-sm text-zinc-400">{c.name}</span>
                </div>
                <span className="text-xs text-zinc-600">{c.status}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
