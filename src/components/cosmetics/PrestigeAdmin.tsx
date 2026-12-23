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
    event: ["sovereign", "winter"],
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
        <div className="overflow-auto max-h-96">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Collection</th>
                <th>Version</th>
                <th>Availability</th>
                <th>Earned</th>
              </tr>
            </thead>
            <tbody>
              {data.quests.map((q) => (
                <tr key={q.slug}>
                  <td>{editions.find((e) => "quest-" + e.id === q.slug)?.name || q.slug}</td>
                  <td>{q.rule_version}</td>
                  <td>
                    {!q.is_active
                      ? "Inactive"
                      : q.eligibility_rules.event
                        ? "Event window"
                        : "Active"}
                  </td>
                  <td>{q.user_achievements[0]?.count ?? "Unavailable"}</td>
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
