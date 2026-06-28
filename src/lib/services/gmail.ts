import { importAttachment, isSupportedAttachment } from "./email-sync";

const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export function getGoogleAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES,
    access_type: "offline",
    prompt: "consent select_account",
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params}`;
}

export async function exchangeGoogleCode(
  code: string,
  redirectUri: string
): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${await res.text()}`);
  return res.json();
}

export async function refreshGoogleToken(
  refreshToken: string
): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google token refresh failed: ${await res.text()}`);
  return res.json();
}

export async function getGoogleUserEmail(accessToken: string): Promise<string> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("Failed to get Google user info");
  const data = await res.json();
  return data.email as string;
}

async function gmailGet(path: string, accessToken: string) {
  const res = await fetch(`${GMAIL_API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Gmail API ${res.status}: ${await res.text()}`);
  return res.json();
}

// Searches for emails from 2025 with tax-relevant attachments
const SEARCH_QUERY =
  "has:attachment (invoice OR receipt OR Rechnung OR Quittung OR Beleg OR Mahnung OR statement " +
  "OR PayPal OR Klarna OR Stripe OR \"Amazon\" OR booking OR Airbnb OR subscription OR Abonnement) " +
  "after:2025/01/01 -in:spam -in:trash";

export interface SyncStats {
  imported: number;
  duplicates: number;
  errors: number;
}

export async function syncGmailAccount(
  sourceId: string,
  userId: string,
  accessToken: string,
  lastSyncedAt: Date | null,
  apiKey: string | undefined
): Promise<SyncStats> {
  const stats: SyncStats = { imported: 0, duplicates: 0, errors: 0 };

  let query = SEARCH_QUERY;
  if (lastSyncedAt) {
    const d = lastSyncedAt;
    query += ` after:${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  }

  let pageToken: string | undefined;
  do {
    const qs = new URLSearchParams({ q: query, maxResults: "50" });
    if (pageToken) qs.set("pageToken", pageToken);

    const listData = await gmailGet(`/messages?${qs}`, accessToken);
    const messages: Array<{ id: string }> = listData.messages ?? [];
    pageToken = listData.nextPageToken;

    for (const msg of messages) {
      try {
        const full = await gmailGet(`/messages/${msg.id}?format=full`, accessToken);
        const emailDate = new Date(parseInt(full.internalDate as string));
        const headers: Array<{ name: string; value: string }> = full.payload?.headers ?? [];
        const emailSubject = getHeader(headers, "Subject") ?? "(no subject)";
        const emailFrom = getHeader(headers, "From") ?? "";

        const attachments = extractAttachments(full.payload);
        for (const att of attachments) {
          if (!isSupportedAttachment(att.filename, att.mimeType)) continue;
          if (att.size > 10 * 1024 * 1024) continue; // skip >10 MB

          let base64: string;
          if (att.data) {
            base64 = att.data;
          } else if (att.attachmentId) {
            const attData = await gmailGet(
              `/messages/${msg.id}/attachments/${att.attachmentId}`,
              accessToken
            );
            base64 = attData.data as string;
          } else {
            continue;
          }

          // Gmail uses URL-safe base64
          const buffer = Buffer.from(base64.replace(/-/g, "+").replace(/_/g, "/"), "base64");

          const result = await importAttachment({
            userId, sourceId,
            filename: att.filename,
            mimeType: att.mimeType,
            content: buffer,
            emailDate, emailSubject, emailFrom,
            messageId: msg.id,
            apiKey,
          });

          if (result === "imported") stats.imported++;
          else if (result === "duplicate") stats.duplicates++;
        }
      } catch (err: any) {
        console.error(`Gmail message ${msg.id} error:`, err.message);
        stats.errors++;
      }
    }
  } while (pageToken);

  return stats;
}

function getHeader(
  headers: Array<{ name: string; value: string }>,
  name: string
): string | undefined {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;
}

interface RawAttachment {
  filename: string;
  mimeType: string;
  attachmentId?: string;
  data?: string;
  size: number;
}

function extractAttachments(payload: any): RawAttachment[] {
  const result: RawAttachment[] = [];
  function walk(part: any) {
    if (part.filename && part.body) {
      result.push({
        filename: part.filename,
        mimeType: part.mimeType ?? "application/octet-stream",
        attachmentId: part.body.attachmentId,
        data: part.body.data,
        size: part.body.size ?? 0,
      });
    }
    for (const child of part.parts ?? []) walk(child);
  }
  walk(payload);
  return result;
}
