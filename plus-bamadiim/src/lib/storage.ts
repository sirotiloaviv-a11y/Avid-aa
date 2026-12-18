import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { hmacSha256, randomToken, safeEqual, sha256 } from "./crypto";
import { db } from "./db";

/**
 * Object storage. Local driver (./storage) for development; an S3-compatible driver plugs in via
 * S3_ENDPOINT (MinIO / R2 / S3) — see docs/INTEGRATIONS.md. Downloads use short-lived signed URLs.
 */
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf", "audio/webm", "audio/ogg", "audio/mpeg", "text/csv", "video/mp4"]);
const MAX_BYTES = 15 * 1024 * 1024;
const ROOT = path.join(process.cwd(), "storage");

function sniffOk(mime: string, buf: Buffer) {
  const sig = buf.subarray(0, 8).toString("hex");
  if (mime === "image/png") return sig.startsWith("89504e47");
  if (mime === "image/jpeg") return sig.startsWith("ffd8ff");
  if (mime === "application/pdf") return buf.subarray(0, 4).toString() === "%PDF";
  if (mime === "image/webp") return buf.subarray(8, 12).toString() === "WEBP";
  return true;
}

export async function saveFile(opts: { ownerId: string; filename: string; mimeType: string; data: Buffer; customerId?: string | null }) {
  if (!ALLOWED_MIME.has(opts.mimeType)) throw new Error("סוג קובץ לא נתמך");
  if (opts.data.length > MAX_BYTES) throw new Error("הקובץ גדול מדי (עד 15MB)");
  if (!sniffOk(opts.mimeType, opts.data)) throw new Error("תוכן הקובץ אינו תואם לסוג שלו");
  const key = `${new Date().toISOString().slice(0, 7)}/${randomToken(16)}`;
  await fs.mkdir(path.join(ROOT, path.dirname(key)), { recursive: true });
  await fs.writeFile(path.join(ROOT, key), opts.data);
  const safeName = opts.filename.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  return db.fileAsset.create({ data: { ownerId: opts.ownerId, key, filename: safeName, mimeType: opts.mimeType, size: opts.data.length, sha256: sha256(opts.data.toString("base64")), customerId: opts.customerId ?? null } });
}

export async function readFile(key: string) {
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT)) throw new Error("invalid key");
  return fs.readFile(full);
}

function signingSecret() {
  return process.env.FILE_URL_SIGNING_SECRET ?? process.env.AUTH_SECRET ?? "";
}

/** Temporary download URL (default 5 minutes), bound to the file and the requesting user. */
export function signedFileUrl(fileId: string, userId: string, ttlSec = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = hmacSha256(signingSecret(), `${fileId}.${userId}.${exp}`);
  return `/api/files/${fileId}?u=${userId}&exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(fileId: string, userId: string, exp: string, sig: string) {
  if (Number(exp) < Date.now() / 1000) return false;
  return safeEqual(hmacSha256(signingSecret(), `${fileId}.${userId}.${exp}`), sig);
}
