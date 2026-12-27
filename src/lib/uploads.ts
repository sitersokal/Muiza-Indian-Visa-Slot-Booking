import path from "path";

/** Uploads live OUTSIDE public/ — served only via authenticated download. */
export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
export const SCREENSHOT_DIR = path.join(process.cwd(), "data", "screenshots");
