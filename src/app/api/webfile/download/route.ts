import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { withAuth } from "@/lib/auth";
import { safeJoin } from "@/lib/filename";
import { readFile } from "fs/promises";
import path from "path";
import { UPLOAD_DIR } from "@/lib/uploads";

/** Authenticated, path-safe file download (replaces public/uploads). */
export const GET = withAuth(async (req: NextRequest) => {
  try {
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "invalid_id" }, { status: 400 });
    }
    const rows = await db.select().from(webfiles).where(eq(webfiles.id, id));
    if (!rows.length) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const row = rows[0];
    const basename = path.basename(row.filePath);
    const target = safeJoin(UPLOAD_DIR, basename);
    const data = await readFile(target);

    const safeDownloadName = row.filename.replace(/[^\w.\-]+/g, "_");
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": row.fileType || "application/octet-stream",
        "Content-Length": String(data.length),
        "Content-Disposition": `attachment; filename="${safeDownloadName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "download_failed" }, { status: 500 });
  }
});
