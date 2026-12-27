import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";

/** Auth probe — 200 when session/bearer valid, 401 otherwise. */
export const GET = withAuth(async (_req: NextRequest) => {
  return NextResponse.json({ authenticated: true });
});
