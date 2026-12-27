import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { journeyState } from "@/db/schema";
import { eq } from "drizzle-orm";
import { withAuth } from "@/lib/auth";
import { tryTransition, createSnapshot, type JourneyStage } from "@/shared/state-machine";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/**
 * Persisted journey state (resume contract).
 * GET  → all profile snapshots
 * PUT  → validated stage transition + patch for one profile
 */
export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const rows = await db.select().from(journeyState);
    return NextResponse.json(rows, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});

export const PUT = withAuth(async (req: NextRequest) => {
  try {
    const body = await req.json().catch(() => ({}));
    const profileId = String(body?.profileId ?? "default").slice(0, 64);
    const to = body?.to as JourneyStage | undefined;
    if (!to) return NextResponse.json({ error: "to_required" }, { status: 400, headers: corsHeaders() });

    const existing = await db.select().from(journeyState).where(eq(journeyState.profileId, profileId));
    const prev = existing[0]
      ? {
          ...createSnapshot(profileId),
          stage: existing[0].stage as JourneyStage,
          attempt: existing[0].attempt,
          cycle: existing[0].cycle,
          datesFound: existing[0].datesFound,
          nextRetryAt: existing[0].nextRetryAt,
          lastError: existing[0].lastError,
          idempotencyKey: existing[0].idempotencyKey,
          updatedAt: existing[0].updatedAt?.getTime() ?? Date.now(),
        }
      : createSnapshot(profileId);

    const patch: Record<string, unknown> = {};
    if (typeof body?.attempt === "number") patch.attempt = body.attempt;
    if (typeof body?.cycle === "number") patch.cycle = body.cycle;
    if (typeof body?.datesFound === "number") patch.datesFound = body.datesFound;
    if (typeof body?.nextRetryAt === "number") patch.nextRetryAt = body.nextRetryAt;
    if (typeof body?.lastError === "string") patch.lastError = body.lastError.slice(0, 500);

    const result = tryTransition(prev, to, patch);
    if (!result.ok) {
      return NextResponse.json(
        { error: "illegal_transition", reason: result.reason },
        { status: 409, headers: corsHeaders() },
      );
    }

    const s = result.snapshot;
    const row = {
      profileId,
      stage: s.stage,
      attempt: s.attempt,
      cycle: s.cycle,
      datesFound: s.datesFound,
      nextRetryAt: s.nextRetryAt,
      lastError: s.lastError,
      idempotencyKey: s.idempotencyKey,
      updatedAt: new Date(),
    };

    if (existing.length > 0) {
      await db.update(journeyState).set(row).where(eq(journeyState.profileId, profileId));
    } else {
      await db.insert(journeyState).values(row);
    }

    return NextResponse.json({ success: true, snapshot: s }, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "save_failed" }, { status: 500, headers: corsHeaders() });
  }
});
