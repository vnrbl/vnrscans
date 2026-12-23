import { metrics, type Conditions } from "@/lib/cosmetics/prestige";
import type { FullUserCosmeticsPayload } from "@/lib/cosmetics/server";

export function QuestProgress({
  data,
  slug,
}: {
  data: Pick<FullUserCosmeticsPayload, "stats" | "quests">;
  slug?: string;
}) {
  const quest = slug && data.quests[slug];
  if (!quest) return null;
  const { rules, version, earned } = quest,
    stats = data.stats;
  const event = rules.event ? stats.events?.[String(rules.event)] : undefined;
  const conditions = Object.entries(rules).filter(([k]) => k !== "event");
  const future = conditions.some(([k, v]) => Number(v) > (stats.capacity?.[k] ?? Infinity));
  return (
    <section className="quest-progress">
      <strong>
        {earned
          ? "Earned " + new Date(earned).toLocaleDateString()
          : !quest.active
            ? "Preview only"
            : future
              ? "Future milestone"
              : rules.event && !event?.active
                ? "Outside event window"
                : "Verified progress"}{" "}
        · v{version}
      </strong>
      {!earned &&
        conditions.map(([key, target]) => {
          const current = Number(({ ...stats, ...event } as Record<string, unknown>)[key]);
          return (
            <label key={key}>
              {metrics[key as keyof Conditions]} ·{" "}
              {Number.isFinite(current) ? current.toLocaleString() : "Unavailable"} /{" "}
              {Number(target).toLocaleString()}
              {Number.isFinite(current) && <progress value={current} max={Number(target)} />}
            </label>
          );
        })}
      {!earned && (
        <small>
          Only verified activity since tracking began counts.{" "}
          {rules.contributions ? "Staff must accept and review distinct series requests." : ""}
        </small>
      )}
    </section>
  );
}
