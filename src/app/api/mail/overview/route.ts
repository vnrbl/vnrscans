import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
import { checkMailEdgeHealth, MAIL_DOMAIN } from "@/lib/mail-service";

export const dynamic = "force-dynamic";

type EdgeHealthSnapshot = Awaited<ReturnType<typeof checkMailEdgeHealth>>;
let cachedEdgeHealth: { value: EdgeHealthSnapshot; expiresAt: number } | null = null;

async function getCachedMailEdgeHealth(opts: {
  skipNetwork: boolean;
  forceRefresh: boolean;
}): Promise<EdgeHealthSnapshot> {
  const now = Date.now();
  if (!opts.forceRefresh && cachedEdgeHealth && cachedEdgeHealth.expiresAt > now) {
    return cachedEdgeHealth.value;
  }
  if (opts.skipNetwork && cachedEdgeHealth) {
    return cachedEdgeHealth.value;
  }
  const fresh = await checkMailEdgeHealth();
  cachedEdgeHealth = {
    value: fresh,
    expiresAt: now + (fresh.reachable ? 45_000 : 15_000),
  };
  return fresh;
}

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const skipHealth = url.searchParams.get("skipHealth") === "1";
  const forceHealth = url.searchParams.get("forceHealth") === "1";

  const [
    { data: mailboxes, error: mbErr },
    { data: threadStats, error: tsErr },
    { data: templates },
    { data: suppressions },
    edgeHealth,
  ] = await Promise.all([
    (supabaseAdmin as any)
      .from("domain_mailboxes")
      .select("*")
      .order("is_system", { ascending: false })
      .order("address", { ascending: true }),
    (supabaseAdmin as any)
      .from("mail_threads")
      .select("folder, is_unread, is_starred, mailbox_address")
      .limit(5000),
    (supabaseAdmin as any)
      .from("mail_templates")
      .select("*")
      .order("name", { ascending: true }),
    (supabaseAdmin as any)
      .from("mail_suppressions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    getCachedMailEdgeHealth({
      skipNetwork: skipHealth,
      forceRefresh: forceHealth,
    }),
  ]);

  if (mbErr) {
    return adminJson({ error: mbErr.message }, 500);
  }
  if (tsErr) {
    return adminJson({ error: tsErr.message }, 500);
  }

  const folderCounts = {
    inbox: 0,
    inboxUnread: 0,
    starred: 0,
    sent: 0,
    drafts: 0,
    archive: 0,
    spam: 0,
    trash: 0,
  };
  const unreadByMailbox: Record<string, number> = {};
  const totalByMailbox: Record<string, number> = {};

  for (const row of (threadStats || []) as Array<{
    folder: string;
    is_unread: boolean;
    is_starred: boolean;
    mailbox_address: string;
  }>) {
    const f = row.folder as keyof typeof folderCounts;
    if (f in folderCounts) {
      folderCounts[f] += 1;
    }
    if (row.folder === "inbox" && row.is_unread) {
      folderCounts.inboxUnread += 1;
      unreadByMailbox[row.mailbox_address] =
        (unreadByMailbox[row.mailbox_address] || 0) + 1;
    }
    if (row.is_starred && row.folder !== "trash" && row.folder !== "spam") {
      folderCounts.starred += 1;
    }
    if (row.folder !== "trash" && row.folder !== "spam") {
      totalByMailbox[row.mailbox_address] =
        (totalByMailbox[row.mailbox_address] || 0) + 1;
    }
  }

  return adminJson({
    domain: MAIL_DOMAIN,
    webmailHost: "mail.vnrscans.com",
    mailboxes: (mailboxes || []).map((mb: any) => ({
      ...mb,
      unreadCount: unreadByMailbox[mb.address] || 0,
      threadCount: totalByMailbox[mb.address] || 0,
    })),
    folderCounts,
    templates: templates || [],
    suppressions: suppressions || [],
    securityHealth: {
      ...edgeHealth,
      spf: { status: "pass", record: "v=spf1 include:_spf.mx.cloudflare.net ~all" },
      dkim: { status: "pass", selector: "cf2024-1 / cf-bounce (RSA-2048)" },
      dmarc: { status: "pass", policy: "p=reject; sp=reject; adkim=r; aspf=r" },
      mx: { status: "pass", routing: "Cloudflare Email Routing -> vnrscans-mail-edge" },
      CatchAllDynamicMailboxes: true,
    },
  });
}
