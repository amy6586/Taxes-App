import { importAttachment, isSupportedAttachment } from "./email-sync";
import type { SyncStats } from "./gmail";

const MS_SCOPES =
  "https://graph.microsoft.com/Mail.Read offline_access https://graph.microsoft.com/User.Read";
const MS_AUTH_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const MS_TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const GRAPH = "https://graph.microsoft.com/v1.0";

export function getMicrosoftAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: process.env.MICROSOFT_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: MS_SCOPES,
    state,
    prompt: "select_account",
  });
  return `${MS_AUTH_URL}?${params}`;
}

export async function exchangeMicrosoftCode(
  code: string,
  redirectUri: string
): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  const res = await fetch(MS_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.MICROSOFT_CLIENT_ID!,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Microsoft token exchange failed: ${await res.text()}`);
  return res.json();
}

export async function refreshMicrosoftToken(
  refreshToken: string
): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch(MS_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.MICROSOFT_CLIENT_ID!,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Microsoft token refresh failed: ${await res.text()}`);
  return res.json();
}

export async function getMicrosoftUserEmail(accessToken: string): Promise<string> {
  const res = await fetch(`${GRAPH}/me?$select=mail,userPrincipalName`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("Failed to get Microsoft user info");
  const data = await res.json();
  return (data.mail ?? data.userPrincipalName) as string;
}

async function graphGet(path: string, accessToken: string) {
  const url = path.startsWith("http") ? path : `${GRAPH}${path}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Graph API ${res.status}: ${await res.text()}`);
  return res.json();
}

const TAX_KEYWORDS = [
  "invoice", "receipt", "rechnung", "quittung", "beleg", "mahnung",
  "statement", "paypal", "klarna", "stripe", "amazon", "booking",
  "airbnb", "order", "bestellung", "zahlung", "payment", "bill", "subscription",
];

function isTaxRelevant(subject: string): boolean {
  const lower = subject.toLowerCase();
  return TAX_KEYWORDS.some((k) => lower.includes(k));
}

export async function syncOutlookAccount(
  sourceId: string,
  userId: string,
  accessToken: string,
  lastSyncedAt: Date | null,
  apiKey: string | undefined
): Promise<SyncStats> {
  const stats: SyncStats = { imported: 0, duplicates: 0, errors: 0 };

  const since = lastSyncedAt ?? new Date("2025-01-01T00:00:00Z");
  const filter = `hasAttachments eq true and receivedDateTime ge ${since.toISOString()}`;
  const select = "id,subject,from,receivedDateTime";

  let next: string | undefined =
    `${GRAPH}/me/messages?$filter=${encodeURIComponent(filter)}&$select=${select}&$top=50`;

  while (next) {
    const data = await graphGet(next, accessToken);
    const messages: any[] = data.value ?? [];
    next = data["@odata.nextLink"];

    for (const msg of messages) {
      try {
        const subject: string = msg.subject ?? "";
        if (!isTaxRelevant(subject)) continue;

        const emailDate = new Date(msg.receivedDateTime);
        const emailFrom: string = msg.from?.emailAddress?.address ?? "";

        const attsData = await graphGet(
          `/me/messages/${msg.id}/attachments?$select=id,name,contentType,size,isInline`,
          accessToken
        );
        const attachments: any[] = attsData.value ?? [];

        for (const att of attachments) {
          if (att.isInline) continue;
          if (!isSupportedAttachment(att.name ?? "", att.contentType ?? "")) continue;
          if ((att.size ?? 0) > 10 * 1024 * 1024) continue;

          const full = await graphGet(`/me/messages/${msg.id}/attachments/${att.id}`, accessToken);
          const base64: string = full.contentBytes;
          if (!base64) continue;

          const buffer = Buffer.from(base64, "base64");
          const result = await importAttachment({
            userId, sourceId,
            filename: att.name ?? "attachment",
            mimeType: att.contentType ?? "application/octet-stream",
            content: buffer,
            emailDate, emailSubject: subject, emailFrom,
            messageId: msg.id,
            apiKey,
          });

          if (result === "imported") stats.imported++;
          else if (result === "duplicate") stats.duplicates++;
        }
      } catch (err: any) {
        console.error(`Outlook message ${msg.id} error:`, err.message);
        stats.errors++;
      }
    }
  }

  return stats;
}
