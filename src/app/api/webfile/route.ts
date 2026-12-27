import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webfiles } from "@/db/schema";
import { withAuth } from "@/lib/auth";
import { sanitizeFilename, safeJoin } from "@/lib/filename";
import { corsHeaders, handleOptions } from "@/lib/cors";
import { mkdir, writeFile } from "fs/promises";
import { UPLOAD_DIR } from "@/lib/uploads";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/** Metadata only — no absolute paths, no file contents. */
export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const rows = await db
      .select({
        id: webfiles.id,
        filename: webfiles.filename,
        fileType: webfiles.fileType,
        fileSize: webfiles.fileSize,
        createdAt: webfiles.createdAt,
        url: webfiles.id, // client uses /api/webfile/download?id=
      })
      .from(webfiles);
    const shaped = rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      fileType: r.fileType,
      fileSize: r.fileSize,
      createdAt: r.createdAt,
      url: `/api/webfile/download?id=${r.id}`,
    }));
    return NextResponse.json(shaped, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});

export const POST = withAuth(async (req: NextRequest) => {
  try {
    await mkdir(UPLOAD_DIR, { recursive: true });
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file_required" }, { status: 400, headers: corsHeaders() });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "file_too_large" }, { status: 413, headers: corsHeaders() });
    }

    const safeName = sanitizeFilename(file.name);
    const storedName = `${Date.now()}_${safeName}`;
    const target = safeJoin(UPLOAD_DIR, storedName);

    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(target, bytes);

    const result = await db
      .insert(webfiles)
      .values({
        filename: safeName,
        filePath: storedName, // basename only
        fileType: file.type || "application/octet-stream",
        fileSize: file.size,
      })
      .returning({ id: webfiles.id });

    return NextResponse.json(
      { success: true, id: result[0].id, filename: safeName, url: `/api/webfile/download?id=${result[0].id}` },
      { headers: corsHeaders() },
    );
  } catch {
    return NextResponse.json({ error: "upload_failed" }, { status: 500, headers: corsHeaders() });
  }
});
