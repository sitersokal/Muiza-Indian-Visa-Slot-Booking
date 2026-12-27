import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { withAuth } from "@/lib/auth";

const EXT_FILES = [
  "manifest.json",
  "background.js",
  "popup.html",
  "popup.js",
  "content.js",
  "content.css",
  "engine.js",
  "otp.js",
  "vault.js",
];

export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const zip = new JSZip();
    const extDir = join(process.cwd(), "extension");

    for (const file of EXT_FILES) {
      const path = join(extDir, file);
      if (!existsSync(path)) continue;
      zip.file(file, readFileSync(path, "utf-8"));
    }

    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    const uint8 = new Uint8Array(buffer);

    return new NextResponse(uint8, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="madness-black-muiza.zip"',
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
});
