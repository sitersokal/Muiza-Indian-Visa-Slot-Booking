import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, authConfigured, createSessionValue } from "@/lib/auth";
import { safeEqual } from "@/lib/crypto";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/** Exchange DASHBOARD_TOKEN for an HMAC-signed 24h session cookie. */
export async function POST(req: NextRequest) {
  if (!authConfigured()) {
    return NextResponse.json({ error: "auth_not_configured" }, { status: 503, headers: corsHeaders() });
  }
  const body = await req.json().catch(() => ({}));
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token || !safeEqual(token, process.env.DASHBOARD_TOKEN as string)) {
    return NextResponse.json({ error: "invalid_token" }, { status: 401, headers: corsHeaders() });
  }
  const res = NextResponse.json({ success: true }, { headers: corsHeaders() });
  res.cookies.set(SESSION_COOKIE, createSessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return res;
}
