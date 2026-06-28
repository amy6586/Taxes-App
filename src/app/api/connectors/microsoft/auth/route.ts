import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { verification } from "@/lib/db/schema";
import { headers } from "next/headers";
import { getMicrosoftAuthUrl } from "@/lib/services/outlook";
import { randomBytes } from "crypto";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!process.env.MICROSOFT_CLIENT_ID) {
    return NextResponse.json(
      { error: "MICROSOFT_CLIENT_ID not configured" },
      { status: 500 }
    );
  }

  const state = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(verification).values({
    id: `oauth_${state}`,
    identifier: `oauth:microsoft:${state}`,
    value: session.user.id,
    expiresAt,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const appUrl = process.env.APP_URL || "http://localhost:3000";
  const redirectUri = `${appUrl}/api/connectors/microsoft/callback`;
  const authUrl = getMicrosoftAuthUrl(state, redirectUri);

  return NextResponse.redirect(authUrl);
}
