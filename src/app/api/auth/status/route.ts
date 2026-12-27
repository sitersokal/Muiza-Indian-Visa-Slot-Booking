import { NextResponse } from "next/server";
import { authConfigured } from "@/lib/auth";

/** Public: tells the dashboard whether a login gate is required. */
export async function GET() {
  return NextResponse.json({ configured: authConfigured() });
}
