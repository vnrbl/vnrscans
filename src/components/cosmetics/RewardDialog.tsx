"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Gift, LockKeyhole, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRefreshIdentities } from "./Identity";
import { collectionOutfit } from "./CosmeticArt";
import { SeasonInsignia } from "./SeasonInsignia";
import { editions } from "@/lib/cosmetics/prestige";
import "./reward.css";

type Props = {
  title: string;
  locked?: boolean;
  children?: ReactNode;
  onClose: () => void;
  action?: ReactNode;
  image?: string;
};

export function RewardDialog({ title, locked, children, onClose, action, image }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const Icon = locked ? LockKeyhole : Gift;
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={id}
      className="reward-window"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div>
        <button type="button" aria-label="Close" onClick={onClose}>
          <X size={17} />
        </button>
        <div className="reward-emblem">
          {image ? <img src={image} width={84} height={84} alt="" /> : <Icon size={40} />}
        </div>
        <small>{locked ? "How to unlock" : "Reward unlocked"}</small>
        <h2 id={id}>{title}</h2>
        {children}
        <footer>
          {action}
          <button type="button" onClick={onClose}>
            {action ? "Later" : "Got it"}
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}

export function SetReward({
  earnedSeason,
  slugs,
  onClose,
  children,
}: {
  earnedSeason?: number;
  slugs: string[];
  onClose: () => void;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = useRefreshIdentities();
  const sets = editions.filter((e) => slugs.includes("quest-" + e.id));
  async function equip(name: string) {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw Error();
      const res = await fetch("/api/cosmetics/equip", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + data.session.access_token,
        },
        body: JSON.stringify(collectionOutfit(name)),
      });
      if (!res.ok) throw Error();
      refresh();
      setMessage(name + " equipped.");
    } catch {
      setMessage("Could not equip this set. Check ownership in Profile Studio.");
    } finally {
      setBusy(false);
    }
  }
  if (!sets.length) return null;
  return (
    <RewardDialog
      title={sets.map((e) => e.name).join(" · ")}
      onClose={onClose}
      image={"/cosmetics/svg/p-" + sets[0].id + "-achievement_badge.svg"}
      action={
        message
          ? undefined
          : sets.map((e) => (
              <button type="button" key={e.id} disabled={busy} onClick={() => void equip(e.name)}>
                Equip {sets.length > 1 ? e.name : "set"}
              </button>
            ))
      }
    >
      {earnedSeason && (
        <span className="dao-crest mx-auto">
          <img
            width="196"
            alt=""
            src={"/cosmetics/svg/p-" + sets[0].id + "-profile_frame-crest.svg"}
          />
          <SeasonInsignia edition={sets[0].id} label={"S" + earnedSeason} />
        </span>
      )}
      {children}
      <p role="status">
        {message || "Equipping all eight pieces replaces your current look and featured badges."}
      </p>
      <Link href={"/profile?edition=" + sets[0].id}>Choose individual pieces</Link>
    </RewardDialog>
  );
}

export function ReadingRewards() {
  const [slugs, setSlugs] = useState<string[]>([]);
  useEffect(() => {
    const receive = (event: Event) => setSlugs((event as CustomEvent<string[]>).detail);
    window.addEventListener("cosmetics-earned", receive);
    return () => window.removeEventListener("cosmetics-earned", receive);
  }, []);
  return slugs.length ? <SetReward slugs={slugs} onClose={() => setSlugs([])} /> : null;
}
