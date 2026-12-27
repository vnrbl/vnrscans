import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NO_STORE_HEADERS } from "@/lib/security";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  loadAllSeriesCmsMetaMap,
  saveSeriesCmsMetaFallback,
} from "@/lib/admin/server-service";
import {
  batchWriteMangaBakaLibrary,
  getMangaBakaMyLibraryPage,
  getMangaBakaMyProfile,
  matchMangaBakaSeries,
  pickMangaBakaPrimaryTitle,
  type MangaBakaSeriesRecord,
} from "@/lib/mangabaka";
import {
  decryptMangaBakaSecret,
  encryptMangaBakaSecret,
  readUserIntegrationsRecord,
  resolveActiveMangaBakaCredential,
  revokeMangaBakaOAuthIfNeeded,
  writeUserIntegrationsRecord,
} from "@/lib/mangabaka-vault";

export const dynamic = "force-dynamic";

type LocalReadingStatus = Database["public"]["Enums"]["reading_status"];

async function authenticateReader(req: NextRequest): Promise<{ userId: string; email?: string } | null> {
  const auth = req.headers.get("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user?.id) return null;
  return { userId: data.user.id, email: data.user.email };
}

function normalizeTitleLookup(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
}

function mapRemoteStateToLocal(state?: string | null): LocalReadingStatus {
  const s = String(state || "").toLowerCase();
  if (s === "completed") return "completed";
  if (s === "dropped") return "dropped";
  if (s === "paused" || s === "on_hold") return "on_hold";
  if (s === "plan_to_read" || s === "considering") return "plan_to_read";
  // "reading", "rereading" -> "reading"
  return "reading";
}

function mapLocalStateToRemote(
  status?: LocalReadingStatus | string | null
): "reading" | "completed" | "paused" | "plan_to_read" | "dropped" {
  if (status === "completed") return "completed";
  if (status === "dropped") return "dropped";
  if (status === "on_hold" || status === "paused") return "paused";
  if (status === "plan_to_read") return "plan_to_read";
  return "reading";
}

export async function GET(req: NextRequest) {
  const oauthClientId =
    process.env.MANGABAKA_CLIENT_ID || process.env.NEXT_PUBLIC_MANGABAKA_CLIENT_ID || "";
  const user = await authenticateReader(req);
  if (!user) {
    return NextResponse.json(
      {
        oauthConfigured: Boolean(oauthClientId),
        connected: false,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const state = await readUserIntegrationsRecord(user.userId);
  const cipher = typeof state._server_mangabaka_vault === "string" ? state._server_mangabaka_vault : "";
  const secret = cipher ? decryptMangaBakaSecret(user.userId, cipher) : null;
  const mbProvider = state?.providers?.mangabaka || {};

  return NextResponse.json(
    {
      oauthConfigured: Boolean(oauthClientId),
      connected: Boolean(secret),
      authMethod: secret?.kind ?? null,
      username: secret?.username || mbProvider.username || null,
      lastSync: mbProvider.lastSync || null,
      conflictMode: mbProvider.conflictMode || "RemoteWins",
      syncEnabled: mbProvider.syncEnabled !== false,
    },
    { headers: NO_STORE_HEADERS }
  );
}

const ActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("connect_pat"),
    token: z
      .string()
      .trim()
      .regex(/^mb-[A-Za-z0-9._\-]{8,256}$/, "MangaBaka Personal Access Tokens start with 'mb-'"),
  }),
  z.object({
    action: z.literal("import_list"),
    conflictMode: z.enum(["RemoteWins", "LocalWins"]).optional(),
  }),
  z.object({
    action: z.literal("sync_now"),
    conflictMode: z.enum(["RemoteWins", "LocalWins"]).optional(),
  }),
  z.object({
    action: z.literal("save_state"),
    state: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("unlink"),
  }),
]);

async function buildCatalogMatcher() {
  const [{ data: seriesRows }, cmsMetaMap] = await Promise.all([
    supabaseAdmin
      .from("series")
      .select("id, slug, title, alternative_titles, type")
      .eq("is_hidden", false),
    loadAllSeriesCmsMetaMap(),
  ]);

  const byMangabakaId = new Map<number, any>();
  const byAnilistId = new Map<number, any>();
  const byMalId = new Map<number, any>();
  const byTitleKey = new Map<string, any>();

  for (const s of seriesRows || []) {
    const meta: any = (cmsMetaMap as any)[s.id] || {};
    if (Number(meta.mangabaka_id) > 0) byMangabakaId.set(Number(meta.mangabaka_id), s);
    if (Number(meta.anilist_id) > 0) byAnilistId.set(Number(meta.anilist_id), s);
    if (Number(meta.mal_id) > 0) byMalId.set(Number(meta.mal_id), s);

    const tKey = normalizeTitleLookup(s.title || "");
    if (tKey) byTitleKey.set(tKey, s);
    if (s.alternative_titles) {
      for (const alt of String(s.alternative_titles).split(/[|,/;\n]+/)) {
        const ak = normalizeTitleLookup(alt);
        if (ak && ak.length >= 3 && !byTitleKey.has(ak)) {
          byTitleKey.set(ak, s);
        }
      }
    }
  }

  const matchRemoteSeries = (mbSeries?: MangaBakaSeriesRecord | null) => {
    if (!mbSeries) return null;
    if (mbSeries.id && byMangabakaId.has(Number(mbSeries.id))) {
      return byMangabakaId.get(Number(mbSeries.id));
    }
    const ani = Number(mbSeries.source?.anilist?.id || 0);
    if (ani > 0 && byAnilistId.has(ani)) return byAnilistId.get(ani);
    const mal = Number(mbSeries.source?.my_anime_list?.id || 0);
    if (mal > 0 && byMalId.has(mal)) return byMalId.get(mal);

    const candidates = [
      pickMangaBakaPrimaryTitle(mbSeries),
      mbSeries.title,
      mbSeries.native_title,
      mbSeries.romanized_title,
      ...((mbSeries.titles || []).map((t) => t.title)),
    ].filter(Boolean) as string[];

    for (const c of candidates) {
      const k = normalizeTitleLookup(c);
      if (k && byTitleKey.has(k)) return byTitleKey.get(k);
    }
    return null;
  };

  return {
    seriesRows: seriesRows || [],
    cmsMetaMap,
    byMangabakaId,
    matchRemoteSeries,
  };
}

async function fetchAllRemoteLibraryEntries(cred: any, maxPages = 3) {
  const all: Array<{
    entry: {
      series_id: number;
      state?: string | null;
      rating?: number | null;
      progress_chapter?: number | null;
    };
    series?: MangaBakaSeriesRecord;
  }> = [];

  for (let page = 1; page <= maxPages; page++) {
    const res = await getMangaBakaMyLibraryPage(cred, page, 100);
    if (!res.ok) {
      if (page === 1) throw new Error(res.error || "Could not read MangaBaka library");
      break;
    }
    const items = res.data?.data || [];
    all.push(...items);
    if (!res.data?.pagination?.next || items.length < 100) break;
  }
  return all;
}

export async function POST(req: NextRequest) {
  const user = await authenticateReader(req);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to link or sync integrations." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = ActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const payload = parsed.data;

  // 1. Save client integration preferences while strictly preserving _server_mangabaka_vault
  if (payload.action === "save_state") {
    const sanitized = { ...payload.state };
    delete sanitized._server_mangabaka_vault;
    await writeUserIntegrationsRecord(user.userId, (prev) => ({
      ...prev,
      ...sanitized,
    }));
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  }

  // 2. Connect via MangaBaka Personal Access Token (mb-...)
  if (payload.action === "connect_pat") {
    const profRes = await getMangaBakaMyProfile({
      kind: "pat",
      token: payload.token,
    });
    if (!profRes.ok) {
      return NextResponse.json(
        {
          error:
            profRes.status === 401
              ? "MangaBaka rejected that token (401 Unauthorized). Create a fresh token starting with mb- in MangaBaka Developer Settings."
              : `Could not verify token with MangaBaka: ${profRes.error || "Unknown error"}`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const profObj: any = profRes.data?.data ?? profRes.data ?? {};
    const username =
      String(
        profObj.username ||
          profObj.name ||
          profObj.preferred_username ||
          profObj.handle ||
          "mangabaka_reader"
      )
        .replace(/^@/, "")
        .slice(0, 48) || "mangabaka_reader";

    const nowIso = new Date().toISOString();
    const cipher = encryptMangaBakaSecret(user.userId, {
      kind: "pat",
      token: payload.token,
      username,
      linkedAt: nowIso,
    });

    await writeUserIntegrationsRecord(user.userId, (prev) => {
      const providers =
        prev.providers && typeof prev.providers === "object" ? { ...prev.providers } : {};
      providers.mangabaka = {
        ...(providers.mangabaka || {}),
        connected: true,
        username,
        lastSync: nowIso,
        syncEnabled: providers.mangabaka?.syncEnabled ?? true,
        conflictMode: providers.mangabaka?.conflictMode ?? "RemoteWins",
        syncComments: false,
      };
      return {
        ...prev,
        providers,
        _server_mangabaka_vault: cipher,
      };
    });

    return NextResponse.json(
      {
        ok: true,
        connected: true,
        authMethod: "pat",
        username,
        lastSync: nowIso,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  // 3. Unlink & revoke token
  if (payload.action === "unlink") {
    const state = await readUserIntegrationsRecord(user.userId);
    const cipher =
      typeof state._server_mangabaka_vault === "string" ? state._server_mangabaka_vault : "";
    const secret = cipher ? decryptMangaBakaSecret(user.userId, cipher) : null;
    await revokeMangaBakaOAuthIfNeeded(secret);

    await writeUserIntegrationsRecord(user.userId, (prev) => {
      const providers =
        prev.providers && typeof prev.providers === "object" ? { ...prev.providers } : {};
      providers.mangabaka = {
        ...(providers.mangabaka || {}),
        connected: false,
        username: undefined,
        lastSync: undefined,
      };
      return {
        ...prev,
        providers,
        _server_mangabaka_vault: null,
      };
    });

    return NextResponse.json({ ok: true, connected: false }, { headers: NO_STORE_HEADERS });
  }

  // 4. Import List or Two-Way Sync Now
  const active = await resolveActiveMangaBakaCredential(user.userId);
  if (!active) {
    return NextResponse.json(
      {
        error:
          "Your MangaBaka account is not connected or your token expired. Click Connect on MangaBaka first.",
      },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const conflictMode = payload.conflictMode || "RemoteWins";

  try {
    const [remoteItems, catalog] = await Promise.all([
      fetchAllRemoteLibraryEntries(active.credential, 3),
      buildCatalogMatcher(),
    ]);

    if (payload.action === "import_list") {
      const libraryUpserts: Array<{
        user_id: string;
        series_id: string;
        reading_status: LocalReadingStatus;
        updated_at: string;
      }> = [];
      const bookmarkUpserts: Array<{ user_id: string; series_id: string }> = [];
      const matchedSeriesIds = new Set<string>();
      const unmatchedSample: string[] = [];
      const nowIso = new Date().toISOString();

      for (const item of remoteItems) {
        const localSeries = catalog.matchRemoteSeries(item.series);
        if (!localSeries) {
          const title = item.series ? pickMangaBakaPrimaryTitle(item.series) : `#${item.entry.series_id}`;
          if (unmatchedSample.length < 5) unmatchedSample.push(title);
          continue;
        }
        if (matchedSeriesIds.has(localSeries.id)) continue;
        matchedSeriesIds.add(localSeries.id);

        libraryUpserts.push({
          user_id: user.userId,
          series_id: localSeries.id,
          reading_status: mapRemoteStateToLocal(item.entry?.state),
          updated_at: nowIso,
        });
        bookmarkUpserts.push({
          user_id: user.userId,
          series_id: localSeries.id,
        });
      }

      if (libraryUpserts.length > 0) {
        await supabaseAdmin
          .from("user_library")
          .upsert(libraryUpserts, { onConflict: "user_id,series_id" });
        await supabaseAdmin
          .from("bookmarks")
          .upsert(bookmarkUpserts, { onConflict: "user_id,series_id", ignoreDuplicates: true });
      }

      await writeUserIntegrationsRecord(user.userId, (prev) => {
        const providers =
          prev.providers && typeof prev.providers === "object" ? { ...prev.providers } : {};
        providers.mangabaka = {
          ...(providers.mangabaka || {}),
          connected: true,
          username: active.secret.username,
          lastSync: nowIso,
        };
        return { ...prev, providers };
      });

      return NextResponse.json(
        {
          ok: true,
          remoteTotal: remoteItems.length,
          importedCount: libraryUpserts.length,
          unmatchedCount: Math.max(0, remoteItems.length - libraryUpserts.length),
          unmatchedSample,
          lastSync: nowIso,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // action === "sync_now": Two-way library & chapter progress sync
    const [{ data: localLibRows }, { data: historyRows }] = await Promise.all([
      supabaseAdmin
        .from("user_library")
        .select("series_id, reading_status")
        .eq("user_id", user.userId),
      supabaseAdmin
        .from("reading_history")
        .select("series_id, chapter:chapter_id(chapter_number)")
        .eq("user_id", user.userId),
    ]);

    const localMaxChBySeries = new Map<string, number>();
    for (const h of (historyRows || []) as any[]) {
      const chObj = Array.isArray(h.chapter) ? h.chapter[0] : h.chapter;
      const num = Number(chObj?.chapter_number ?? 0);
      if (Number.isFinite(num) && num > (localMaxChBySeries.get(h.series_id) || 0)) {
        localMaxChBySeries.set(h.series_id, Math.floor(num));
      }
    }

    const remoteByMbId = new Map<number, (typeof remoteItems)[number]>();
    const remoteByLocalSeriesId = new Map<string, (typeof remoteItems)[number]>();
    for (const rItem of remoteItems) {
      if (rItem.entry?.series_id) remoteByMbId.set(Number(rItem.entry.series_id), rItem);
      const matched = catalog.matchRemoteSeries(rItem.series);
      if (matched) remoteByLocalSeriesId.set(matched.id, rItem);
    }

    const seriesById = new Map(catalog.seriesRows.map((s: any) => [s.id, s]));
    const localSeriesMap = new Map<string, LocalReadingStatus>();
    for (const row of localLibRows || []) {
      localSeriesMap.set(row.series_id, row.reading_status);
    }
    for (const sId of localMaxChBySeries.keys()) {
      if (!localSeriesMap.has(sId)) localSeriesMap.set(sId, "reading");
    }

    const outboundBatch: Array<{
      series_id: number;
      state?: "reading" | "completed" | "paused" | "plan_to_read" | "dropped";
      progress_chapter?: number;
    }> = [];
    const inboundUpserts: Array<{
      user_id: string;
      series_id: string;
      reading_status: LocalReadingStatus;
      updated_at: string;
    }> = [];
    const nowIso = new Date().toISOString();

    // A) Pull remote entries missing locally (or winning conflicts under RemoteWins)
    for (const [localSeriesId, rItem] of remoteByLocalSeriesId.entries()) {
      const hasLocal = localSeriesMap.has(localSeriesId);
      if (!hasLocal || conflictMode === "RemoteWins") {
        inboundUpserts.push({
          user_id: user.userId,
          series_id: localSeriesId,
          reading_status: mapRemoteStateToLocal(rItem.entry?.state),
          updated_at: nowIso,
        });
      }
    }

    // B) Push local entries to MangaBaka (resolving MangaBaka series ID if needed)
    let resolvedLookups = 0;
    for (const [localSeriesId, localStatus] of localSeriesMap.entries()) {
      const sRow = seriesById.get(localSeriesId);
      if (!sRow) continue;

      const meta: any = (catalog.cmsMetaMap as any)[localSeriesId] || {};
      let mbId = Number(meta.mangabaka_id || 0);
      const matchedRemote = remoteByLocalSeriesId.get(localSeriesId);
      if (!mbId && matchedRemote?.entry?.series_id) {
        mbId = Number(matchedRemote.entry.series_id);
      }
      if (!mbId && resolvedLookups < 12) {
        resolvedLookups++;
        const matches = await matchMangaBakaSeries(sRow.title, 2);
        if (matches[0]?.id) {
          mbId = Number(matches[0].id);
          await saveSeriesCmsMetaFallback(localSeriesId, {
            ...meta,
            mangabaka_id: mbId,
          } as any).catch(() => {});
        }
      }
      if (!mbId) continue;

      const existingRemote = remoteByMbId.get(mbId);
      const localProgress = localMaxChBySeries.get(localSeriesId) || 0;
      const remoteProgress = Number(existingRemote?.entry?.progress_chapter || 0);

      if (existingRemote && conflictMode === "RemoteWins") {
        // Only push if local progress is strictly ahead while remote has 0
        if (localProgress > remoteProgress && remoteProgress === 0) {
          outboundBatch.push({
            series_id: mbId,
            state: mapLocalStateToRemote(mapRemoteStateToLocal(existingRemote.entry.state)),
            progress_chapter: localProgress,
          });
        }
        continue;
      }

      const finalProgress =
        conflictMode === "LocalWins"
          ? localProgress || remoteProgress
          : Math.max(localProgress, remoteProgress);

      outboundBatch.push({
        series_id: mbId,
        state: mapLocalStateToRemote(localStatus),
        ...(finalProgress > 0 ? { progress_chapter: finalProgress } : {}),
      });
    }

    if (inboundUpserts.length > 0) {
      await supabaseAdmin
        .from("user_library")
        .upsert(inboundUpserts, { onConflict: "user_id,series_id" });
    }

    let pushedCount = 0;
    let pushWarning: string | null = null;
    if (outboundBatch.length > 0) {
      const pushRes = await batchWriteMangaBakaLibrary(
        active.credential,
        outboundBatch.slice(0, 100)
      );
      if (pushRes.ok) {
        pushedCount = Math.min(outboundBatch.length, 100);
      } else {
        pushWarning = pushRes.error || "MangaBaka rejected batch write (check library.write scope)";
      }
    }

    await writeUserIntegrationsRecord(user.userId, (prev) => {
      const providers =
        prev.providers && typeof prev.providers === "object" ? { ...prev.providers } : {};
      providers.mangabaka = {
        ...(providers.mangabaka || {}),
        connected: true,
        username: active.secret.username,
        lastSync: nowIso,
        conflictMode,
      };
      return { ...prev, providers };
    });

    return NextResponse.json(
      {
        ok: true,
        pulledCount: inboundUpserts.length,
        pushedCount,
        remoteTotal: remoteItems.length,
        pushWarning,
        lastSync: nowIso,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "MangaBaka sync failed" },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
