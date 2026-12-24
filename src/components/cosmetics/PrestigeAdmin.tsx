"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { editions } from "@/lib/cosmetics/prestige";
type Snapshot = {
  events: { id: string; enabled: boolean; starts: string | null; ends: string | null }[];
  products: { edition: string; enabled: boolean; test_price: string | null }[];
  quests: {
    slug: string;
    is_active: boolean;
    rule_version: number;
    eligibility_rules: Record<string, number | string>;
    user_achievements: { count: number }[];
  }[];
  assets: { id: string; is_active: boolean; asset_svg: string; metadata: { edition: string } }[];
};
async function request(body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/admin/prestige", {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + data.session?.access_token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error();
  return r.json() as Promise<Snapshot>;
}
export default function PrestigeAdmin() {
  const { data, error, refetch } = useQuery<Snapshot>({
    queryKey: ["admin-prestige"],
    queryFn: () => request(),
    retry: false,
    gcTime: 0,
  });
  const [checking, setChecking] = useState(false);
  const [op, select] = useState("event"),
    [target, set] = useState("sovereign"),
    [message, say] = useState("");
  const options: Record<string, string[]> = {
    event: ["sovereign", "winter", "new_year"],
    product: ["emerald-dominion", "throne-of-doom"],
    edition: editions.map((e) => e.id),
    review: [],
    rules: data?.quests.map((q) => q.slug) ?? [],
    refresh: ["boards"],
    reconcile: [],
  };
  if (!data) return <p>{error ? "Prestige data unavailable" : "Checking eligibility records…"}</p>;
  const event = data.events.find((e) => e.id === target);
  const quest = data.quests.find((q) => q.slug === target);
  const product = data.products.find((p) => p.edition === target);
  const pieces = data.assets.filter((a) => a.metadata.edition === target);
  const enabled =
    event?.enabled ?? product?.enabled ?? (pieces.length === 8 && pieces.every((a) => a.is_active));
  const inputId = op === "review" || op === "reconcile";
  return (
    <details className="editorial-card p-4">
      <summary>Prestige · events, unlocks and rankings</summary>
      <Review />
      <p className="my-3">
        Dates use your local time. Paid products are sandbox only. Supporter and Popular activation
        requires separate policy approval.
      </p>
      <form
        className="grid gap-3 max-w-xl"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          try {
            const date = (key: string) =>
              fields.get(key) ? new Date(String(fields.get(key))).toISOString() : null;
            await request({
              op,
              target: inputId ? fields.get("source") : target,
              reason_text: fields.get("reason"),
              settings: {
                enabled: fields.has("enabled"),
                ...(op === "event"
                  ? { starts: date("starts"), ends: date("ends") }
                  : op === "product"
                    ? { price: fields.get("price") || null }
                    : op === "review"
                      ? { kind: fields.get("kind") }
                      : op === "rules"
                        ? { rules: JSON.parse(String(fields.get("rules"))) }
                        : {}),
              },
            });
            say("Saved in the audit log.");
            await refetch();
          } catch {
            say("Change refused. Check the target, approval, dates and rule limits.");
          }
        }}
      >
        <select
          aria-label="Operation"
          value={op}
          onChange={(e) => {
            select(e.target.value);
            set(options[e.target.value][0] || "");
            say("");
          }}
        >
          {Object.keys(options).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {!inputId && (
          <select value={target} aria-label="Target" onChange={(e) => set(e.target.value)}>
            {options[op].map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        )}
        <fieldset key={op + target} className="grid gap-3">
          {op === "event" &&
            ["starts", "ends"].map((k) => {
              const raw = k === "starts" ? event?.starts : event?.ends;
              const date = raw ? new Date(raw) : null;
              return (
                <label key={k}>
                  {k}{" "}
                  <input
                    type="datetime-local"
                    name={k}
                    defaultValue={
                      date
                        ? new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                            .toISOString()
                            .slice(0, 16)
                        : ""
                    }
                  />
                </label>
              );
            })}
          {op === "product" && (
            <label>
              Stripe test price ID · USD 10{" "}
              <input name="price" defaultValue={product?.test_price || ""} />
            </label>
          )}
          {op === "reconcile" && (
            <label>
              Account ID <input name="source" required />
            </label>
          )}
          {op === "edition" && (
            <p>
              {pieces.filter((a) => a.is_active).length} of 8 pieces active. Disabling an edition
              hides it even for owners.
            </p>
          )}
          {op === "review" && (
            <>
              <select name="kind" aria-label="Review type">
                <option>contribution</option>
                <option>engagement</option>
              </select>
              <input
                name="source"
                aria-label="Reviewed record ID"
                required
                placeholder="Approved request ID or reviewed Moment like ID"
              />
            </>
          )}
          {op === "rules" && (
            <textarea
              aria-label="Quest thresholds"
              name="rules"
              defaultValue={JSON.stringify(quest?.eligibility_rules)}
              required
            />
          )}
          {!["rules", "refresh", "reconcile"].includes(op) && (
            <label>
              <input type="checkbox" name="enabled" defaultChecked={enabled} /> Enable or approve
            </label>
          )}
          <input
            aria-label="Reason for this change"
            name="reason"
            required
            minLength={6}
            placeholder="Reason for this change"
          />
        </fieldset>
        <button className="border rounded-lg p-2">Save {op}</button>
      </form>
      <p role="status" className="break-words">
        {message}
      </p>
      <button
        className="my-3 underline"
        type="button"
        disabled={checking}
        onClick={async () => {
          setChecking(true);
          const missing: string[] = [];
          const paths = data.assets.flatMap(({ asset_svg, id }) => {
            if (asset_svg !== "/cosmetics/svg/" + id + ".svg" || !/^p-[a-z0-9_-]+$/.test(id)) {
              missing.push(id);
              return [];
            }
            const parts = id.endsWith("-profile_frame") ? ["", "-crest", "-side"] : [""];
            return parts.flatMap((part) =>
              ["", "-compact"].map((size) => asset_svg.replace(".svg", size + part + ".svg")),
            );
          });
          for (let offset = 0; offset < paths.length; offset += 6) {
            say("Checking artwork " + offset + " / " + paths.length);
            await Promise.all(
              paths.slice(offset, offset + 6).map(async (path) => {
                const ok = await fetch(path, { method: "HEAD" }).then(
                  (r) => r.ok && r.headers.get("content-type")?.includes("image/svg+xml"),
                  () => false,
                );
                if (!ok) missing.push(path);
              }),
            );
          }
          setChecking(false);
          say(
            missing.length
              ? "Missing assets " + missing.join(", ")
              : paths.length + " of 900 artwork files checked.",
          );
        }}
      >
        Check asset references
      </button>
      <details>
        <summary>Quest grants by collection</summary>
        <div
          tabIndex={0}
          role="region"
          aria-label="Quest grants by collection"
          className="overflow-auto max-h-96"
        >
          <table className="w-full text-left text-sm border-separate border-spacing-0">
            <thead className="sticky top-0 z-[1] bg-[var(--surface-1)]">
              <tr>
                <th className="py-1.5 pr-3">Collection</th>
                <th className="py-1.5 pr-3">Version</th>
                <th className="py-1.5 pr-3">Availability</th>
                <th className="py-1.5">Earned</th>
              </tr>
            </thead>
            <tbody>
              {data.quests.map((q) => (
                <tr key={q.slug}>
                  <td className="py-1 pr-3">{editions.find((e) => "quest-" + e.id === q.slug)?.name || q.slug}</td>
                  <td className="py-1 pr-3">{q.rule_version}</td>
                  <td className="py-1 pr-3">
                    {!q.is_active
                      ? "Inactive"
                      : q.eligibility_rules.event
                        ? "Event window"
                        : "Active"}
                  </td>
                  <td className="py-1">{q.user_achievements[0]?.count ?? "Unavailable"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {Object.entries(data).map(([key, values]) => (
        <details key={key}>
          <summary>{key}</summary>
          <pre className="overflow-auto max-h-80 text-xs">{JSON.stringify(values, null, 2)}</pre>
        </details>
      ))}
    </details>
  );
}

type ReviewData = {
  readers: {
    user_id: string;
    username: string;
    stored_qi: number;
    expected_qi: number;
    stored_level: number;
    expected_level: number;
    invalid_ranks: number;
    duplicates: number;
    legacy: number;
    orphaned: number;
    missing_grants: number;
    stale_equipment: string[] | null;
  }[];
  snapshots: { board: string; stale: boolean }[];
  audit: unknown[];
  seasonAt: string | null;
};
function Review() {
  const [page, show] = useState<ReviewData>(),
    [busy, wait] = useState(false),
    [error, say] = useState(false);
  async function preview(after?: string) {
    wait(true);
    say(false);
    show(undefined);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/admin/progression" + (after ? "?after=" + after : ""), {
        cache: "no-store",
        headers: { Authorization: "Bearer " + data.session?.access_token },
      });
      if (!r.ok) throw Error();
      show(await r.json());
    } catch {
      say(true);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="my-4 space-y-3">
      <h3>Progression integrity</h3>
      <button disabled={busy} type="button" onClick={() => preview()}>
        {busy ? "Comparing ledgers…" : "Preview repairs"}
      </button>
      {error && <p role="alert">Audit unavailable.</p>}
      {page && (
        <>
          <p>Read only · Stored → verified. No records will change.</p>
          <p>
            Stale boards ·{" "}
            {page.snapshots
              .filter((s) => s.stale)
              .map((s) => s.board)
              .join(", ") || "None"}{" "}
            · Season calculated {page.seasonAt || "Pending"}
          </p>
          <div
            tabIndex={0}
            role="region"
            aria-label="Reader progression discrepancy overview"
            className="overflow-auto max-h-80 rounded-lg border border-current/15"
          >
            <table className="w-full text-left text-xs border-separate border-spacing-0">
              <thead className="sticky top-0 z-[1] bg-[var(--surface-1)]">
                <tr>
                  <th className="p-2 sticky left-0 bg-[var(--surface-1)]">Reader</th>
                  <th className="p-2">Qi (Stored → Verified)</th>
                  <th className="p-2">Level</th>
                  <th className="p-2">Legacy</th>
                  <th className="p-2">Duplicates</th>
                  <th className="p-2">Rank Diffs</th>
                  <th className="p-2">Orphans</th>
                  <th className="p-2">Missing Grants</th>
                  <th className="p-2">Stale Gear</th>
                </tr>
              </thead>
              <tbody>
                {page.readers.map((r) => (
                  <tr key={r.user_id} className="border-t border-current/10">
                    <th className="p-2 font-semibold sticky left-0 bg-[var(--surface-1)]">
                      {r.username || r.user_id.slice(0, 8)}
                    </th>
                    <td className="p-2 tabular-nums">
                      {r.stored_qi} → {r.expected_qi}
                    </td>
                    <td className="p-2 tabular-nums">
                      {r.stored_level} → {r.expected_level}
                    </td>
                    <td className="p-2 tabular-nums">{r.legacy}</td>
                    <td className="p-2 tabular-nums">{r.duplicates}</td>
                    <td className="p-2 tabular-nums">{r.invalid_ranks}</td>
                    <td className="p-2 tabular-nums">{r.orphaned}</td>
                    <td className="p-2 tabular-nums">{r.missing_grants}</td>
                    <td className="p-2 tabular-nums">{r.stale_equipment?.length || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {page.readers.map((r) => (
            <details key={r.user_id}>
              <summary>
                {r.username} · Qi {r.stored_qi} → {r.expected_qi} · Level {r.stored_level} →{" "}
                {r.expected_level} · Legacy {r.legacy} · Duplicates {r.duplicates} · Rank mismatches{" "}
                {r.invalid_ranks} · Orphans {r.orphaned} · Missing grants {r.missing_grants} · Stale
                pieces {r.stale_equipment?.length || 0}
              </summary>
              <pre className="overflow-auto">{JSON.stringify(r, null, 2)}</pre>
            </details>
          ))}
          {page.readers.length === 50 && (
            <button type="button" onClick={() => preview(page.readers[49].user_id)}>
              Next 50
            </button>
          )}
          <details>
            <summary>Latest audit entries</summary>
            <pre className="overflow-auto">{JSON.stringify(page.audit, null, 2)}</pre>
          </details>
        </>
      )}
    </section>
  );
}
