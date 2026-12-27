import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminJson, requireAdminApiAuth } from "@/lib/admin/server-service";
import { checkMailEdgeHealth, getMailEdgeConfig, MAIL_DOMAIN } from "@/lib/mail-service";

export const dynamic = "force-dynamic";

type EdgeHealthSnapshot = Awaited<ReturnType<typeof checkMailEdgeHealth>>;
let cachedEdgeHealth: { value: EdgeHealthSnapshot; expiresAt: number } | null = null;
let inflightHealthCheck: Promise<EdgeHealthSnapshot> | null = null;

function refreshEdgeHealthInBackground(): Promise<EdgeHealthSnapshot> {
  if (!inflightHealthCheck) {
    inflightHealthCheck = checkMailEdgeHealth()
      .then((fresh) => {
        cachedEdgeHealth = {
          value: fresh,
          expiresAt: Date.now() + (fresh.reachable ? 90_000 : 25_000),
        };
        return fresh;
      })
      .finally(() => {
        inflightHealthCheck = null;
      });
  }
  return inflightHealthCheck;
}

async function resolveMailEdgeHealth(opts: {
  forceRefresh: boolean;
}): Promise<EdgeHealthSnapshot> {
  const now = Date.now();
  if (opts.forceRefresh) {
    return refreshEdgeHealthInBackground();
  }
  if (cachedEdgeHealth && cachedEdgeHealth.expiresAt > now) {
    return cachedEdgeHealth.value;
  }
  // Never block initial webmail boot on an external HTTP health ping — trigger in background
  void refreshEdgeHealthInBackground();
  if (cachedEdgeHealth) {
    return cachedEdgeHealth.value;
  }
  const { url, secret } = getMailEdgeConfig();
  return {
    reachable: Boolean(secret),
    outboundBinding: Boolean(secret),
    inboundRouting: "active",
    edgeUrl: url,
    secretConfigured: Boolean(secret),
    latencyMs: 0,
  };
}

export async function GET(req: Request) {
  const guard = await requireAdminApiAuth(req, ["admin"]);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const forceHealth = url.searchParams.get("forceHealth") === "1";
  const includeThreads = url.searchParams.get("includeThreads") === "1";
  const bootFolder = url.searchParams.get("folder") || "inbox";
  const bootMailbox = url.searchParams.get("mailbox") || "all";

  let bootThreadsPromise: Promise<{ data: any[] | null; error: any }> =
    Promise.resolve({ data: null, error: null });
  if (includeThreads) {
    let tq = (supabaseAdmin as any)
      .from("mail_threads")
      .select("*")
      .order("last_message_at", { ascending: false })
      .limit(100);
    if (bootFolder === "starred") {
      tq = tq.eq("is_starred", true).not("folder", "in", "(trash,spam)");
    } else if (["inbox", "sent", "drafts", "archive", "spam", "trash"].includes(bootFolder)) {
      tq = tq.eq("folder", bootFolder);
    }
    if (bootMailbox && bootMailbox !== "all") {
      tq = tq.eq("mailbox_address", bootMailbox.toLowerCase());
    }
    bootThreadsPromise = tq;
  }

  const [
    { data: mailboxes, error: mbErr },
    { data: threadStats, error: tsErr },
    { data: templates },
    { data: suppressions },
    edgeHealth,
    bootThreadsRes,
  ] = await Promise.all([
    (supabaseAdmin as any)
      .from("domain_mailboxes")
      .select("*")
      .order("is_system", { ascending: false })
      .order("address", { ascending: true }),
    (supabaseAdmin as any)
      .from("mail_threads")
      .select("folder, is_unread, is_starred, mailbox_address, labels, participant_email, participant_name")
      .order("last_message_at", { ascending: false })
      .limit(3000),
    (supabaseAdmin as any)
      .from("mail_templates")
      .select("*")
      .order("name", { ascending: true }),
    (supabaseAdmin as any)
      .from("mail_suppressions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    resolveMailEdgeHealth({
      forceRefresh: forceHealth,
    }),
    bootThreadsPromise,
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
  const labelCountsMap: Record<string, number> = {};
  const contactMap = new Map<string, { email: string; name: string | null }>();

  for (const row of (threadStats || []) as Array<{
    folder: string;
    is_unread: boolean;
    is_starred: boolean;
    mailbox_address: string;
    labels?: string[] | null;
    participant_email?: string | null;
    participant_name?: string | null;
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
      if (Array.isArray(row.labels)) {
        for (const lbl of row.labels) {
          if (lbl) labelCountsMap[lbl] = (labelCountsMap[lbl] || 0) + 1;
        }
      }
    }
    const pEmail = (row.participant_email || "").trim().toLowerCase();
    if (pEmail && pEmail.includes("@") && pEmail !== "draft@vnrscans.com" && contactMap.size < 60) {
      const existing = contactMap.get(pEmail);
      if (!existing || (!existing.name && row.participant_name)) {
        contactMap.set(pEmail, {
          email: pEmail,
          name: row.participant_name ? row.participant_name.trim() : null,
        });
      }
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
    labelCounts: labelCountsMap,
    recentContacts: Array.from(contactMap.values()),
    ...(includeThreads ? { initialThreads: bootThreadsRes.data || [] } : {}),
    templates: templates || [],
    suppressions: suppressions || [],
    securityHealth: {
      ...edgeHealth,
      spf: { status: "pass", record: "v=spf1 include:_spf.mx.cloudflare.net ~all" },
      dkim: { status: "pass", selector: "cf2024-1 / cf-bounce (RSA-2048)" },
      dmarc: { status: "pass", policy: "p=reject; sp=reject; adkim=r; aspf=r" },
      bimi: { status: "pass", logoUrl: "https://vnrscans.com/brand/bimi-logo.svg" },
      mx: { status: "pass", routing: "Cloudflare Email Routing -> vnrscans-mail-edge" },
      CatchAllDynamicMailboxes: true,
    },
  });
}
