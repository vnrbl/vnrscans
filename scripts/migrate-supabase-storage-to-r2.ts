/**
 * Migration Script: Supabase Storage -> Cloudflare R2 + CDN
 *
 * Scans manga/catalog tables (`chapter_pages`, `series`, `series_covers`) for
 * images hosted on Supabase Storage (`*.supabase.co/storage/...`), downloads
 * them, uploads them to Cloudflare R2, and rewrites the database URLs to the
 * public R2/CDN URL.
 *
 * Upload backends (in order of preference):
 *   1. Direct R2 S3 API (recommended for bulk migration):
 *        R2_ACCOUNT_ID=...
 *        R2_ACCESS_KEY_ID=...
 *        R2_SECRET_ACCESS_KEY=...
 *        R2_BUCKET=vnrscans-media           (optional, default vnrscans-media)
 *   2. Cloudflare Worker fallback:
 *        WORKER_URL=https://<worker>.workers.dev
 *        WORKER_UPLOAD_SECRET=...           (optional, matches worker secret)
 *
 * Public URL written to the DB:
 *   MEDIA_PUBLIC_URL=https://media.vnrscans.com   (R2 custom domain, optional)
 *   NEXT_PUBLIC_MEDIA_URL=...                    (alternative env name)
 *   Defaults to: ${SITE_URL}/media/<key>         (SITE_URL defaults to https://vnrscans.com)
 *
 * Required Supabase env vars:
 *   NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   npx tsx scripts/migrate-supabase-storage-to-r2.ts --dry-run
 *   npx tsx scripts/migrate-supabase-storage-to-r2.ts
 *   npx tsx scripts/migrate-supabase-storage-to-r2.ts --delete-from-supabase
 *   npx tsx scripts/migrate-supabase-storage-to-r2.ts --only=chapter_pages,covers
 *   npx tsx scripts/migrate-supabase-storage-to-r2.ts --limit=100
 */

import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AwsClient } from "aws4fetch";
import { config } from "dotenv";

config();
config({ path: ".env.local" });

// ---------- CLI flags ----------

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string): string | undefined => {
  const prefix = `--${name}=`;
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
};

if (flag("--help") || flag("-h")) {
  console.log(`Usage: npx tsx scripts/migrate-supabase-storage-to-r2.ts [options]

Options:
  --dry-run                 Report matching rows without downloading/uploading
  --delete-from-supabase    Delete original objects after ALL rows are updated
  --only=<list>             Comma list of: chapter_pages,covers,series_covers
  --limit=<n>               Stop after migrating n items (useful for a test run)
  --help                    Show this help
`);
  process.exit(0);
}

const shouldDeleteOriginal = flag("--delete-from-supabase");
const dryRun = flag("--dry-run");
const onlyArg = option("only");
const only = new Set(
  (onlyArg ? onlyArg.split(",") : ["chapter_pages", "covers", "series_covers"])
    .map((s) => s.trim())
    .filter(Boolean)
);
const limitArg = option("limit");
const itemLimit = limitArg ? Math.max(0, Number.parseInt(limitArg, 10) || 0) : 0;

// ---------- Config ----------

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const r2AccountId = process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID;
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID;
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const r2BucketName = process.env.R2_BUCKET || "vnrscans-media";

const workerUrl = (
  process.env.WORKER_URL ||
  process.env.CLOUDFLARE_WORKER_URL ||
  ""
).replace(/\/+$/, "");
const workerSecret = process.env.WORKER_UPLOAD_SECRET;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  process.exit(1);
}

const canUseR2S3 = Boolean(r2AccountId && r2AccessKeyId && r2SecretAccessKey);
if (!canUseR2S3 && !workerUrl) {
  console.error(
    "No upload backend configured.\n" +
      "Set R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY (recommended),\n" +
      "or set WORKER_URL (and optional WORKER_UPLOAD_SECRET) to use the Worker /assets/upload endpoint."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const aws = canUseR2S3
  ? new AwsClient({
      accessKeyId: r2AccessKeyId!,
      secretAccessKey: r2SecretAccessKey!,
      service: "s3",
      region: "auto",
    })
  : null;

function publicMediaUrl(key: string): string {
  const explicit =
    process.env.MEDIA_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_MEDIA_URL ||
    process.env.R2_PUBLIC_URL;
  if (explicit) return `${explicit.replace(/\/+$/, "")}/${key}`;

  const site = (
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://vnrscans.com"
  ).replace(/\/+$/, "");
  return `${site}/media/${key}`;
}

// ---------- Content types ----------

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
};

function extFromUrl(url: string): string | null {
  const clean = url.split("?")[0].split("#")[0];
  const match = clean.match(/\.([a-zA-Z0-9]+)$/);
  const ext = match?.[1]?.toLowerCase();
  if (ext && MIME_BY_EXT[ext]) return ext === "jpeg" ? "jpg" : ext;
  return null;
}

function resolveImageType(headerValue: string | null, sourceUrl: string): {
  contentType: string;
  ext: string;
} | null {
  const raw = (headerValue || "").split(";")[0].trim().toLowerCase();
  const mime = raw === "image/jpg" ? "image/jpeg" : raw;
  if (EXT_BY_MIME[mime]) {
    return { contentType: mime, ext: EXT_BY_MIME[mime] };
  }
  const extFromName = extFromUrl(sourceUrl);
  if (extFromName && MIME_BY_EXT[extFromName]) {
    return { contentType: MIME_BY_EXT[extFromName], ext: extFromName };
  }
  return null;
}

function hashUrl(url: string): string {
  return crypto.createHash("sha256").update(url).digest("hex").slice(0, 10);
}

function sanitizeSegment(input: string, fallback: string): string {
  const cleaned = String(input || "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

function encodePath(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

// ---------- Upload backends ----------

async function uploadToR2(key: string, buffer: ArrayBuffer, contentType: string): Promise<void> {
  if (aws && r2AccountId) {
    const url = `https://${r2AccountId}.r2.cloudflarestorage.com/${encodeURIComponent(
      r2BucketName
    )}/${encodePath(key)}`;
    const res = await aws.fetch(url, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: buffer,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`R2 PUT failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return;
  }

  const base64 = Buffer.from(buffer).toString("base64");
  const res = await fetch(`${workerUrl}/assets/upload`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(workerSecret ? { "x-worker-secret": workerSecret } : {}),
    },
    body: JSON.stringify({ key, data: base64, contentType }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Worker upload failed (${res.status}): ${text.slice(0, 200)}`);
  }
}

// ---------- Supabase Storage URL parsing (for optional cleanup) ----------

function parseSupabaseStorageUrl(url: string): { bucket: string; path: string } | null {
  const match = url.match(
    /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/?#]+)\/([^?#]+)/
  );
  if (!match) return null;
  try {
    return {
      bucket: decodeURIComponent(match[1]),
      path: decodeURIComponent(match[2]),
    };
  } catch {
    return null;
  }
}

// ---------- Migration core ----------

type TableName = "chapter_pages" | "series" | "series_covers";
type ColumnName = "image_url" | "cover_url";

interface RowJob {
  table: TableName;
  id: string;
  column: ColumnName;
  oldUrl: string;
  keyBase: string; // key without extension
}

const stats = {
  migrated: 0,
  updatedRows: 0,
  failed: 0,
  deletedOriginals: 0,
  skippedMissing: 0,
};

// oldUrl -> newUrl (also doubles as dedupe cache for shared images)
const migratedUrls = new Map<string, string>();
// old URL -> storage location for optional post-migration cleanup
const originalsToDelete = new Map<string, { bucket: string; path: string }>();
// Any URL that had at least one failed row must NOT be deleted from Supabase
const failedOldUrls = new Set<string>();

function shouldStop(): boolean {
  return itemLimit > 0 && stats.migrated >= itemLimit;
}

async function migrateUrl(job: RowJob): Promise<string> {
  const cached = migratedUrls.get(job.oldUrl);
  if (cached) return cached;

  const res = await fetch(job.oldUrl, {
    signal: AbortSignal.timeout(30_000),
    headers: {
      "User-Agent": "VNRScans-R2-Migrator/1.0",
      Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*,*/*;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }

  const resolved = resolveImageType(res.headers.get("content-type"), job.oldUrl);
  if (!resolved) {
    throw new Error(
      `Unsupported content type: ${res.headers.get("content-type") || "unknown"}`
    );
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error("Downloaded file is empty");
  }

  const key = `${job.keyBase}.${resolved.ext}`;
  await uploadToR2(key, buffer, resolved.contentType);
  const newUrl = publicMediaUrl(key);
  migratedUrls.set(job.oldUrl, newUrl);
  stats.migrated++;

  if (shouldDeleteOriginal) {
    const parsed = parseSupabaseStorageUrl(job.oldUrl);
    if (parsed) originalsToDelete.set(job.oldUrl, parsed);
  }

  return newUrl;
}

async function updateRow(job: RowJob, newUrl: string): Promise<void> {
  const { error } = await supabase
    .from(job.table)
    .update({ [job.column]: newUrl })
    .eq("id", job.id);
  if (error) throw new Error(`DB update failed: ${error.message}`);
  stats.updatedRows++;
}

async function processJob(job: RowJob): Promise<void> {
  if (shouldStop()) return;
  if (dryRun) {
    stats.migrated++;
    console.log(`  [dry-run] ${job.table}.${job.column} ${job.id}: ${job.oldUrl}`);
    return;
  }

  try {
    const newUrl = await migrateUrl(job);
    await updateRow(job, newUrl);
  } catch (err: any) {
    stats.failed++;
    failedOldUrls.add(job.oldUrl);
    console.warn(`  [FAIL] ${job.table}/${job.id}: ${err?.message || err}`);
  }
}

const SOURCE_PATTERN = "%supabase.co/storage%";
const PAGE_SIZE = 200;

async function migrateCursorTable(
  table: TableName,
  column: ColumnName,
  keyBaseForRow: (row: any) => string
): Promise<void> {
  console.log(`\nScanning ${table}.${column} ...`);
  let lastId: string | null = null;
  let scanned = 0;
  let totalInTable = 0;

  const extraColumns =
    table === "chapter_pages"
      ? ", chapter_id, page_number"
      : table === "series"
        ? ", slug"
        : table === "series_covers"
          ? ", series_id"
          : "";

  while (!shouldStop()) {
    let query = supabase
      .from(table)
      .select(`id, ${column}${extraColumns}`)
      .like(column, SOURCE_PATTERN)
      .order("id", { ascending: true })
      .limit(PAGE_SIZE);
    if (lastId) query = query.gt("id", lastId);

    const { data, error } = await query;
    if (error) throw new Error(`Query ${table} failed: ${error.message}`);
    if (!data || data.length === 0) break;

    totalInTable += data.length;
    for (const row of data as any[]) {
      lastId = String(row.id);
      const oldUrl = row[column] as string | null;
      if (!oldUrl) continue;
      scanned++;

      const job: RowJob = {
        table,
        id: String(row.id),
        column,
        oldUrl,
        keyBase: keyBaseForRow(row),
      };
      await processJob(job);
      if (!dryRun && scanned % 25 === 0) {
        console.log(
          `  ... ${table}: scanned ${scanned}, migrated ${stats.migrated}, failed ${stats.failed}`
        );
      }
      if (shouldStop()) break;
    }

    if (data.length < PAGE_SIZE) break;
  }

  console.log(
    `  ${table}: ${totalInTable} row(s) with Supabase Storage URLs found` +
      (dryRun ? ` (dry-run)` : `, processed ${scanned}`)
  );
}

// ---------- Run ----------

async function cleanupOriginals(supabase: SupabaseClient): Promise<void> {
  if (!shouldDeleteOriginal || dryRun) return;
  const candidates = Array.from(originalsToDelete.entries()).filter(
    ([oldUrl]) => !failedOldUrls.has(oldUrl)
  );
  if (candidates.length === 0) return;

  console.log(
    `\nDeleting ${candidates.length} migrated original object(s) from Supabase Storage...`
  );

  // Group by bucket so we can remove in small batches.
  const byBucket = new Map<string, string[]>();
  for (const [, loc] of candidates) {
    const arr = byBucket.get(loc.bucket) || [];
    arr.push(loc.path);
    byBucket.set(loc.bucket, arr);
  }

  for (const [bucket, paths] of byBucket.entries()) {
    for (let i = 0; i < paths.length; i += 100) {
      const batch = paths.slice(i, i + 100);
      const { error } = await supabase.storage.from(bucket).remove(batch);
      if (error) {
        console.warn(`  [WARN] Failed deleting from bucket "${bucket}": ${error.message}`);
      } else {
        stats.deletedOriginals += batch.length;
      }
    }
  }
}

async function run() {
  console.log("==================================================");
  console.log("  Supabase Storage -> Cloudflare R2 + CDN Migrator");
  console.log("==================================================");
  console.log(`Upload backend:      ${canUseR2S3 ? `R2 S3 API (bucket: ${r2BucketName})` : `Worker: ${workerUrl}`}`);
  console.log(`Public media URL:    ${publicMediaUrl("<key>")}`);
  console.log(`Delete originals:    ${shouldDeleteOriginal ? "YES (after all updates)" : "NO"}`);
  console.log(`Dry run:             ${dryRun ? "YES" : "NO"}`);
  console.log(`Scopes:              ${Array.from(only).join(", ")}`);
  if (itemLimit > 0) console.log(`Item limit:          ${itemLimit}`);
  console.log("");

  if (only.has("chapter_pages")) {
    await migrateCursorTable("chapter_pages", "image_url", (row) => {
      const chapterId = sanitizeSegment(String(row.chapter_id || "unknown"), "unknown");
      const pageNumber = sanitizeSegment(
        String(row.page_number ?? "0").padStart(4, "0"),
        "0000"
      );
      return `chapter-pages/${chapterId}/${pageNumber}-${hashUrl(row.image_url)}`;
    });
  }

  if (only.has("covers")) {
    await migrateCursorTable("series", "cover_url", (row) => {
      const slug = sanitizeSegment(String(row.slug || row.id || "series"), "series");
      return `covers/${slug}/${hashUrl(row.cover_url)}`;
    });
  }

  if (only.has("series_covers")) {
    await migrateCursorTable("series_covers", "image_url", (row) => {
      const seriesId = sanitizeSegment(String(row.series_id || "series"), "series");
      return `covers/${seriesId}/gallery-${hashUrl(row.image_url)}`;
    });
  }

  await cleanupOriginals(supabase);

  console.log("\n==================================================");
  console.log("Migration summary");
  console.log("==================================================");
  console.log(`Migrated objects:       ${stats.migrated}`);
  console.log(`Updated database rows:  ${stats.updatedRows}`);
  console.log(`Failed items:           ${stats.failed}`);
  console.log(`Deleted Supabase files: ${stats.deletedOriginals}`);
  console.log(dryRun ? "\nDry run complete — no changes were made." : "\nMigration complete.");

  if (stats.failed > 0) {
    console.error(
      "\nSome items failed. Re-run the script to retry — already-migrated rows are skipped automatically."
    );
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error("Migration crashed:", err);
  process.exit(1);
});
