import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import { isExplicitCreditPage } from "@/lib/chapter-integrity";
import {
  adminJson,
  archiveToRecycleBin,
  hasOptimisticLockConflict,
  invalidateAdminIntegrityCache,
  reconcileSeriesChapterCount,
  requireAdminApiAuth,
  revalidatePublicReaderCache,
  writeAdminAuditLog,
} from "@/lib/admin/server-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;

  const [chRes, pagesRes, revisionsRes] = await Promise.all([
    supabaseAdmin
      .from("chapters")
      .select("*, series:series_id (id, title, slug, type)")
      .eq("id", id)
      .maybeSingle(),
    supabaseAdmin
      .from("chapter_pages")
      .select("*")
      .eq("chapter_id", id)
      .order("page_number", { ascending: true }),
    supabaseAdmin
      .from("recycle_bin")
      .select("id, title, deleted_at, deleted_by_username, metadata")
      .eq("item_id", id)
      .eq("item_type", "chapter_revision")
      .order("deleted_at", { ascending: false })
      .limit(10),
  ]);

  if (chRes.error || !chRes.data) {
    return adminJson({ error: "Chapter not found." }, 404);
  }

  return adminJson({
    chapter: chRes.data,
    pages: pagesRes.data || [],
    revisions: (revisionsRes.data || []).map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.deleted_at,
      author: r.deleted_by_username || "Staff",
      pageCount: Array.isArray((r.metadata as any)?.pages)
        ? (r.metadata as any).pages.length
        : 0,
    })),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator", "uploader"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const { data: current, error: chErr } = await supabaseAdmin
    .from("chapters")
    .select("*, series:series_id (id, slug, title, type)")
    .eq("id", id)
    .maybeSingle();

  if (chErr || !current) {
    return adminJson({ error: "Chapter not found." }, 404);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON payload." }, 400);
  }

  // Atomic rollback from saved revision snapshot in recycle_bin
  if (body?.action === "rollback_revision" && typeof body?.revisionId === "string") {
    const { data: rev } = await supabaseAdmin
      .from("recycle_bin")
      .select("*")
      .eq("id", body.revisionId)
      .eq("item_id", id)
      .maybeSingle();

    if (!rev) {
      return adminJson({ error: "Revision snapshot not found." }, 404);
    }

    const snap = rev.metadata as any;
    const snapChapter = snap?.chapter || {};
    const snapPages = Array.isArray(snap?.pages) ? snap.pages : [];

    // Snapshot current state before rolling back
    const { data: currentPages } = await supabaseAdmin
      .from("chapter_pages")
      .select("*")
      .eq("chapter_id", id)
      .order("page_number", { ascending: true });

    await archiveToRecycleBin({
      req,
      auth: guard.auth,
      itemId: id,
      itemType: "chapter_revision",
      originalTable: "chapters",
      title: `${(current as any).series?.title || "Series"} · Ch. ${current.chapter_number} (Pre-rollback backup)`,
      reason: `Pre-rollback backup before restoring ${rev.id}`,
      snapshot: { chapter: current, pages: currentPages || [] },
    });

    await supabaseAdmin
      .from("chapters")
      .update({
        title: snapChapter.title ?? current.title,
        novel_content: snapChapter.novel_content ?? current.novel_content,
        status: snapChapter.status ?? current.status,
        workflow_stage: snapChapter.workflow_stage ?? current.workflow_stage,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    await supabaseAdmin.from("chapter_pages").delete().eq("chapter_id", id);
    if (snapPages.length > 0) {
      const rollbackRows = snapPages.map((p: any, idx: number) => ({
        chapter_id: id,
        page_number: idx + 1,
        image_url: p.image_url,
        storage_key: p.storage_key ?? null,
        width: p.width ?? null,
        height: p.height ?? null,
        content_sha256: p.content_sha256 ?? null,
        is_credit_page: Boolean(p.is_credit_page),
      }));
      const rbIns = await (supabaseAdmin.from("chapter_pages") as any).insert(
        rollbackRows
      );
      if (rbIns.error && /content_sha256|is_credit_page/.test(rbIns.error.message || "")) {
        await supabaseAdmin.from("chapter_pages").insert(
          rollbackRows.map(({ content_sha256: _s, is_credit_page: _c, ...rest }: any) => rest)
        );
      }
    }
    await (supabaseAdmin.rpc as any)("recompute_chapter_manifest_status", {
      _chapter_id: id,
    }).catch(() => null);

    await reconcileSeriesChapterCount(current.series_id);
    revalidatePublicReaderCache({
      seriesSlug: (current as any).series?.slug,
      chapterSlug: current.slug,
    });

    await writeAdminAuditLog({
      req,
      auth: guard.auth,
      action: "chapter.rolled_back",
      resourceType: "chapter",
      resourceId: id,
      extra: { restoredRevisionId: rev.id, pageCount: snapPages.length },
    });

    return adminJson({ rolledBack: true, pageCount: snapPages.length });
  }

  if (hasOptimisticLockConflict(current.updated_at, body?.expectedUpdatedAt)) {
    return adminJson(
      {
        error:
          "Conflict detected: this chapter was modified by another staff session. Refresh before saving.",
        currentUpdatedAt: current.updated_at,
      },
      409
    );
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body?.chapterNumber !== undefined && Number.isFinite(Number(body.chapterNumber))) {
    updatePayload.chapter_number = Number(body.chapterNumber);
  }
  if (body?.title !== undefined) {
    updatePayload.title = body.title ? String(body.title).trim() : null;
  }
  if (body?.slug && typeof body.slug === "string") {
    updatePayload.slug = body.slug.trim();
  }
  if (body?.workflowStage && typeof body.workflowStage === "string") {
    updatePayload.workflow_stage = body.workflowStage;
  }
  if (
    body?.status === "draft" ||
    body?.status === "scheduled" ||
    body?.status === "published"
  ) {
    updatePayload.status = body.status;
  }
  if (body?.scheduledAt !== undefined) {
    updatePayload.scheduled_at = body.scheduledAt
      ? new Date(body.scheduledAt).toISOString()
      : null;
  }
  if (body?.novelContent !== undefined) {
    updatePayload.novel_content = body.novelContent;
  }
  if (body?.scanlationGroup !== undefined) {
    updatePayload.scanlation_group = body.scanlationGroup
      ? String(body.scanlationGroup).trim()
      : null;
  }
  if (body?.credits && typeof body.credits === "object") {
    updatePayload.credits = body.credits as Json;
  }
  if (typeof body?.isSample === "boolean") {
    updatePayload.is_sample = body.isSample;
    updatePayload.manifest_status = body.isSample ? "sample" : "ready";
  }

  let updRes = await (supabaseAdmin.from("chapters") as any)
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .single();

  if (updRes.error) {
    delete updatePayload.is_sample;
    delete updatePayload.manifest_status;
    updRes = await supabaseAdmin
      .from("chapters")
      .update(updatePayload as Database["public"]["Tables"]["chapters"]["Update"])
      .eq("id", id)
      .select("*")
      .single();
  }

  if (updRes.error || !updRes.data) {
    return adminJson(
      { error: updRes.error?.message || "Failed to update chapter." },
      500
    );
  }

  // Optional ordered page manifest replacement / reordering
  if (Array.isArray(body?.pages)) {
    const { data: oldPages } = await supabaseAdmin
      .from("chapter_pages")
      .select("*")
      .eq("chapter_id", id)
      .order("page_number", { ascending: true });

    await archiveToRecycleBin({
      req,
      auth: guard.auth,
      itemId: id,
      itemType: "chapter_revision",
      originalTable: "chapters",
      title: `${(current as any).series?.title || "Series"} · Ch. ${current.chapter_number} (Page manifest edit)`,
      reason: "Page reorder/edit snapshot",
      snapshot: { chapter: current, pages: oldPages || [] },
    });

    // Record native public.chapter_revisions snapshot row
    try {
      const { count: revCount } = await (
        supabaseAdmin.from("chapter_revisions" as any) as any
      )
        .select("id", { count: "exact", head: true })
        .eq("chapter_id", id);
      await (supabaseAdmin.from("chapter_revisions" as any) as any).insert({
        chapter_id: id,
        series_id: current.series_id,
        revision_number: (revCount ?? 0) + 1,
        reason: "Page reorder/edit snapshot",
        snapshot: { chapter: current, pages: oldPages || [] },
        created_by: guard.auth.userId,
      });
    } catch {
      // Safe fallback if chapter_revisions table is unavailable
    }

    await supabaseAdmin.from("chapter_pages").delete().eq("chapter_id", id);
    if (body.pages.length > 0) {
      const nextRows = body.pages.map((p: any, idx: number) => {
        const imageUrl = String(p.image_url || p.imageUrl || "").trim();
        const storageKey = p.storage_key ?? p.storageKey ?? null;
        const rawSha = String(p.content_sha256 || p.contentSha256 || "")
          .trim()
          .toLowerCase();
        return {
          chapter_id: id,
          page_number: idx + 1,
          image_url: imageUrl,
          storage_key: storageKey,
          width: p.width ?? null,
          height: p.height ?? null,
          content_sha256: /^[a-f0-9]{64}$/.test(rawSha) ? rawSha : null,
          is_credit_page: isExplicitCreditPage({
            image_url: imageUrl,
            storage_key: storageKey,
            is_credit_page: p.is_credit_page ?? p.isCreditPage ?? false,
          }),
        };
      });
      const ins = await (supabaseAdmin.from("chapter_pages") as any).insert(nextRows);
      if (ins.error && /content_sha256|is_credit_page/.test(ins.error.message || "")) {
        await supabaseAdmin.from("chapter_pages").insert(
          nextRows.map(({ content_sha256: _s, is_credit_page: _c, ...rest }: any) => rest)
        );
      }
    }
  }

  await (supabaseAdmin.rpc as any)("recompute_chapter_manifest_status", {
    _chapter_id: id,
  }).catch(() => null);

  await reconcileSeriesChapterCount(current.series_id);
  invalidateAdminIntegrityCache();
  revalidatePublicReaderCache({
    seriesSlug: (current as any).series?.slug,
    chapterSlug: updRes.data.slug,
  });

  await writeAdminAuditLog({
    req,
    auth: guard.auth,
    action: "chapter.updated",
    resourceType: "chapter",
    resourceId: id,
    previous: {
      chapter_number: current.chapter_number,
      status: current.status,
      workflow_stage: current.workflow_stage,
    },
    next: {
      chapter_number: updRes.data.chapter_number,
      status: updRes.data.status,
      workflow_stage: updRes.data.workflow_stage,
    },
  });

  return adminJson({
    chapter: updRes.data,
    updatedAt: updRes.data.updated_at,
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiAuth(req, ["admin", "moderator"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const { data: current, error } = await supabaseAdmin
    .from("chapters")
    .select("*, series:series_id (id, slug, title)")
    .eq("id", id)
    .maybeSingle();

  if (error || !current) {
    return adminJson({ error: "Chapter not found." }, 404);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const { data: pages } = await supabaseAdmin
    .from("chapter_pages")
    .select("*")
    .eq("chapter_id", id)
    .order("page_number", { ascending: true });

  const recycleEntry = await archiveToRecycleBin({
    req,
    auth: guard.auth,
    itemId: id,
    itemType: "chapter",
    originalTable: "chapters",
    title: `${(current as any).series?.title || "Series"} · Chapter ${current.chapter_number}`,
    reason: body?.reason || "Archived from Admin Studio",
    snapshot: {
      chapter: current,
      pages: pages || [],
    },
  });

  // Delete chapter after storing full reversible snapshot in recycle_bin
  const { error: delErr } = await supabaseAdmin
    .from("chapters")
    .delete()
    .eq("id", id);

  if (delErr) {
    return adminJson({ error: delErr.message }, 500);
  }

  const syncedCount = await reconcileSeriesChapterCount(current.series_id);
  revalidatePublicReaderCache({
    seriesSlug: (current as any).series?.slug,
    chapterSlug: current.slug,
  });

  return adminJson({
    archived: true,
    recycleBinId: recycleEntry?.id,
    syncedChapterCount: syncedCount,
  });
}
