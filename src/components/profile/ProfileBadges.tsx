import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatAppDate } from "@/lib/date";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Check, Lock, Trophy, Sparkles } from "lucide-react";
import { useState, useMemo } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { 
  fallbackBadgeRows, 
  BadgeIcon, 
  enhanceBadge, 
  difficultyWeights,
  difficultyColors,
  type ProfileBadgeRow,
  type NormalizedBadge
} from "@/lib/profileBadges";

type ProfileBadge = ProfileBadgeRow;

type DbUserBadge = {
  id: string;
  badge_id: string;
  earned_at: string | null;
  is_equipped: boolean | null;
  badge: ProfileBadgeRow;
};

type UserBadge = {
  id: string;
  badge_id: string;
  earned_at: string | null;
  is_equipped: boolean | null;
  badge: NormalizedBadge;
};

export function ProfileBadges({ accentColor }: { accentColor?: string }) {
  const qc = useQueryClient();
  const [selectedBadge, setSelectedBadge] = useState<UserBadge | null>(null);

  const accent = accentColor || "#8B5CF6";

  const getBadgeColor = (badgeName: string, defaultColor: string) => {
    if (badgeName === "The Creator") return accent;
    return defaultColor;
  };

  // Fetch user roles
  const userRoles = useQuery({
    queryKey: ["profile-roles-badges"],
    queryFn: async () => {
      try {
        const { data: u } = await supabase.auth.getUser();
        if (!u.user) return [];
        const { data, error } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", u.user.id);
        if (error) return [];
        return (data || []).map((r) => r.role);
      } catch (e) {
        console.error("Error fetching user roles:", e);
        return [];
      }
    },
  });
  const isAdmin = userRoles.data?.includes("admin");

  // Fetch available badges
  const availableBadges = useQuery({
    queryKey: ["profile-badges", "available"],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("profile_badges")
          .select("*")
          .eq("is_active", true)
          .order("name");

        if (error || !data || data.length === 0) {
          return fallbackBadgeRows() as ProfileBadge[];
        }
        return data as ProfileBadge[];
      } catch (e) {
        console.error("Error fetching available badges:", e);
        return fallbackBadgeRows() as ProfileBadge[];
      }
    },
  });

  // Fetch user's earned badges
  const userBadges = useQuery({
    queryKey: ["user-badges"],
    queryFn: async () => {
      try {
        const { data: u } = await supabase.auth.getUser();
        if (!u.user) return [];

        const { data, error } = await supabase
          .from("user_badges")
          .select(`
            *,
            badge:badge_id(*)
          `)
          .eq("user_id", u.user.id);

        if (error) {
          console.error("Error fetching user badges:", error);
          return [];
        }
        return (data || []) as unknown as DbUserBadge[];
      } catch (e) {
        console.error("Error fetching user badges:", e);
        return [];
      }
    },
  });

  // Equip/unequip badge
  const toggleEquipBadge = useMutation({
    mutationFn: async (badgeId: string) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not authenticated");

      const badgeName = availableBadges.data?.find((b) => b.id === badgeId)?.name || 
                        userBadges.data?.find((b) => b.badge_id === badgeId)?.badge?.name;
      if (badgeName === "The Creator" && !isAdmin) {
        throw new Error("This badge is locked: Exclusive to Administrators");
      }

      const userBadge = userBadges.data?.find((b) => b.badge_id === badgeId);

      // If equipping, unequip all others first
      await supabase
          .from("user_badges")
          .update({ is_equipped: false })
          .eq("user_id", u.user.id);

      if (!userBadge) {
        // If they are admin and badge is not in database yet, insert it as equipped!
        const { error } = await supabase
          .from("user_badges")
          .insert({
            user_id: u.user.id,
            badge_id: badgeId,
            is_equipped: true
          });
        if (error) throw error;
      } else {
        // Toggle this badge
        const { error } = await supabase
          .from("user_badges")
          .update({ is_equipped: !userBadge.is_equipped })
          .eq("id", userBadge.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-badges"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Badge updated");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const earnedBadgeIds = new Set(userBadges.data?.map((b) => b.badge_id) || []);
  const equippedBadgeRaw = userBadges.data?.find((b) => b.is_equipped);
  const equippedBadge = equippedBadgeRaw ? {
    ...equippedBadgeRaw,
    badge: enhanceBadge(equippedBadgeRaw.badge as ProfileBadgeRow)
  } : undefined;

  const enhancedUserBadges = useMemo(() => {
    const earned = (userBadges.data || []).map(ub => ({
      ...ub,
      badge: enhanceBadge(ub.badge as ProfileBadgeRow)
    }));

    if (!isAdmin || !availableBadges.data) return earned;

    const earnedIds = new Set(earned.map(e => e.badge_id));
    const pseudoEarned = availableBadges.data
      .filter(b => !earnedIds.has(b.id))
      .map(b => ({
        id: `pseudo-${b.id}`,
        badge_id: b.id,
        earned_at: new Date().toISOString(),
        is_equipped: false,
        badge: enhanceBadge(b as ProfileBadgeRow)
      }));

    return [...earned, ...pseudoEarned];
  }, [userBadges.data, availableBadges.data, isAdmin]);

  const earnedRealms = enhancedUserBadges
    .sort((a, b) => difficultyWeights[a.badge.difficulty] - difficultyWeights[b.badge.difficulty] || a.badge.name.localeCompare(b.badge.name));

  const lockedBadgesRaw = isAdmin ? [] : (availableBadges.data || [])
    .filter(b => !earnedBadgeIds.has(b.id))
    .map(b => enhanceBadge(b as ProfileBadgeRow));
  const lockedRealms = lockedBadgesRaw
    .sort((a, b) => difficultyWeights[a.difficulty] - difficultyWeights[b.difficulty] || a.name.localeCompare(b.name));

  return (
    <TooltipProvider>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h2 className="text-2xl font-bold">Cultivation Badges & Titles</h2>
          <p className="text-sm text-muted-foreground">
            Break through your cultivation realms by completing achievements and milestones
          </p>
        </div>

        {/* Equipped Badge */}
        {equippedBadge && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Card className="p-4 border-2 border-violet-500/50 bg-gradient-to-r from-violet-500/5 to-purple-500/5 cursor-pointer">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-lg p-3 animate-pulse"
                    style={{
                      backgroundColor: `${getBadgeColor(equippedBadge.badge.name, equippedBadge.badge.badge_color || "#8B5CF6")}20`,
                      color: getBadgeColor(equippedBadge.badge.name, equippedBadge.badge.badge_color || "#8B5CF6"),
                    }}
                  >
                    <HistoricalGlyph badge={equippedBadge.badge} className="h-10 w-10"/>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-lg">{equippedBadge.badge.name}</h3>
                      <Badge variant="outline" className="gap-1 bg-violet-500/10 text-violet-500 border-violet-500/30">
                        <Check className="h-3 w-3" />
                        Equipped
                      </Badge>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${difficultyColors[equippedBadge.badge.difficulty]}`}>
                        {equippedBadge.badge.difficulty}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded border bg-muted text-muted-foreground font-semibold">
                        {equippedBadge.badge.category}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {equippedBadge.badge.description}
                    </p>
                    <p className="text-xs text-violet-500 mt-2">
                      Active Dao Realm Title: currently appears next to your username
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleEquipBadge.mutate(equippedBadge.badge_id);
                    }}
                  >
                    Unequip
                  </Button>
                </div>
              </Card>
            </TooltipTrigger>
            <TooltipContent className="p-3 max-w-[280px] bg-card text-card-foreground border">
              <div className="space-y-1">
                <p className="font-bold text-sm text-violet-500">{equippedBadge.badge.category}: {equippedBadge.badge.name}</p>
                <p className="text-xs">{equippedBadge.badge.description}</p>
                <div className="h-px bg-border my-1" />
                <p className="text-[10px] text-muted-foreground">
                  Requirement: {equippedBadge.badge.requirement_type.replace(/_/g, " ")} {equippedBadge.badge.requirement_value ? `(${equippedBadge.badge.requirement_value})` : ""}
                </p>
                <p className="text-[10px] text-emerald-500 font-semibold mt-1">Status: Active Realm {equippedBadge.badge.category}</p>
              </div>
            </TooltipContent>
          </Tooltip>
        )}

        {/* Earned Achievements Section */}
        {earnedRealms.length > 0 && (
          <div className="space-y-4">
            <h3 className="font-semibold text-xl border-b pb-2 text-violet-500">Unlocked Dao Realms ({earnedRealms.length})</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {earnedRealms.map((userBadge) => (
                <Tooltip key={userBadge.id}>
                  <TooltipTrigger asChild>
                    <Card
                      className="p-4 cursor-pointer transition-all hover:shadow-lg relative overflow-hidden"
                      onClick={() => setSelectedBadge(userBadge)}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-lg p-2.5"
                          style={{
                            backgroundColor: `${getBadgeColor(userBadge.badge.name, userBadge.badge.badge_color || "#8B5CF6")}20`,
                            color: getBadgeColor(userBadge.badge.name, userBadge.badge.badge_color || "#8B5CF6"),
                          }}
                        >
                          <HistoricalGlyph badge={userBadge.badge} className="h-6 w-6"/>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-sm truncate">
                            {userBadge.badge.name}
                          </h4>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className={`text-[9px] px-1 py-0.1 rounded border font-bold ${difficultyColors[userBadge.badge.difficulty]}`}>
                              {userBadge.badge.difficulty}
                            </span>
                            <span className="text-[9px] px-1 py-0.1 rounded border bg-muted text-muted-foreground font-semibold">
                              {userBadge.badge.category}
                            </span>
                          </div>
                        </div>
                        {userBadge.is_equipped && (
                          <Check className="h-4 w-4 text-violet-500" />
                        )}
                      </div>
                    </Card>
                  </TooltipTrigger>
                  <TooltipContent className="p-3 max-w-[280px] bg-card text-card-foreground border">
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-violet-500">{userBadge.badge.category}: {userBadge.badge.name}</p>
                      <p className="text-xs">{userBadge.badge.description}</p>
                      <div className="h-px bg-border my-1" />
                      <p className="text-[10px] text-muted-foreground">
                        Requirement: {userBadge.badge.requirement_type.replace(/_/g, " ")} {userBadge.badge.requirement_value ? `(${userBadge.badge.requirement_value})` : ""}
                      </p>
                      <p className="text-[10px] text-emerald-500 font-semibold mt-1">Status: Unlocked {userBadge.badge.category}</p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        {/* Locked Achievements Section */}
        {lockedRealms.length > 0 && (
          <div className="space-y-4">
            <h3 className="font-semibold text-xl border-b pb-2 text-muted-foreground">Locked Dao Realms ({lockedRealms.length})</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {lockedRealms.map((badge) => (
                <Tooltip key={badge.id}>
                  <TooltipTrigger asChild>
                    <Card className="p-3 opacity-60 hover:opacity-100 transition-all cursor-pointer">
                      <div className="flex flex-col items-center text-center gap-2">
                        <div className="relative flex h-12 w-12 items-center justify-center rounded-lg bg-gray-500/10 text-gray-500/40 p-2.5">
                          <HistoricalGlyph badge={badge} className="h-6 w-6 opacity-30"/>
                          <Lock className="absolute h-4 w-4 text-gray-500" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold truncate max-w-[120px]">{badge.name}</p>
                          <div className="flex items-center justify-center gap-1.5 mt-1">
                            <span className={`text-[9px] px-1 py-0.1 rounded border font-bold ${difficultyColors[badge.difficulty]}`}>
                              {badge.difficulty}
                            </span>
                            <span className="text-[9px] px-1 py-0.1 rounded border bg-muted text-muted-foreground font-semibold">
                              {badge.category}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </TooltipTrigger>
                  <TooltipContent className="p-3 max-w-[280px] bg-card text-card-foreground border">
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-yellow-500">🔒 Locked {badge.category}: {badge.name}</p>
                      <p className="text-xs text-muted-foreground mt-1">How to obtain: {badge.description}</p>
                      <div className="h-px bg-border my-1" />
                      <p className="text-[10px] text-muted-foreground">
                        Requirement: {badge.requirement_type.replace(/_/g, " ")} {badge.requirement_value ? `(${badge.requirement_value})` : ""}
                      </p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {enhancedUserBadges.length === 0 && lockedBadgesRaw.length === 0 && (
          <Card className="p-8 text-center">
            <Trophy className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 font-semibold">No Badges Earned Yet</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Keep reading and engaging to earn badges!
            </p>
          </Card>
        )}

      {/* Badge Detail Dialog */}
      {selectedBadge && (
        <Dialog open={!!selectedBadge} onOpenChange={() => setSelectedBadge(null)}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle>Badge Details</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {/* Badge Display */}
              <div className="flex flex-col items-center text-center gap-3">
                <div
                  className="flex h-24 w-24 items-center justify-center rounded-lg p-5"
                  style={{
                    backgroundColor: `${getBadgeColor(selectedBadge.badge.name, selectedBadge.badge.badge_color || "#8B5CF6")}20`,
                    color: getBadgeColor(selectedBadge.badge.name, selectedBadge.badge.badge_color || "#8B5CF6"),
                  }}
                >
                  <HistoricalGlyph badge={selectedBadge.badge} className="h-14 w-14"/>
                </div>
                <div>
                  <h3 className="text-xl font-bold">{selectedBadge.badge.name}</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedBadge.badge.description}
                  </p>
                </div>
              </div>

              {/* Stats */}
              <div className="space-y-2 pt-4 border-t">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Earned</span>
                  <span className="font-medium">
                    {selectedBadge.earned_at ? formatAppDate(selectedBadge.earned_at) : "Unknown"}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Type</span>
                  <span className="font-medium capitalize">
                    {selectedBadge.badge.requirement_type.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <Button
                className="w-full"
                onClick={() => {
                  toggleEquipBadge.mutate(selectedBadge.badge_id);
                  setSelectedBadge(null);
                }}
              >
                {selectedBadge.is_equipped ? (
                  <>Unequip Badge</>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Equip Badge
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      </div>
    </TooltipProvider>
  );
}

const historicalBadges: Record<string,string> = {
  "82b57fcf-6335-41ab-90d4-2ef85e436150": "supreme-dao-ancestor",
  "28964f71-36e4-43f7-b218-5beca14affe3": "qi-condensation-speedrunner",
  "c36c12c0-a10c-4841-9046-6a85e4b0e49d": "grandmaster-of-demonic-cultivation",
  "c0a8bd34-86a4-454b-b99b-d24cc0377ece": "sword-sect-disciple",
  "abced57c-9cbb-46ae-a83c-4f4e79458588": "asura-demon-emperor",
  "5790f860-1472-40fe-b9e6-991db9de11d5": "rising-sun-qi-gatherer",
  "a0e92e5d-6ccd-474e-8165-1b9fb4e79959": "shadow-realm-wanderer",
  "9579810a-28af-4ebc-a287-ec283ed82269": "myriad-beast-emperor",
  "10940bfc-e86a-444c-99b0-58138c74ceb1": "heavenly-dao-gossip-scholar",
  "eda4a93b-1c9c-4e8a-b918-965b6b7c509d": "supreme-immortal-judge"
};
const engraved = new Set(Object.values(historicalBadges));
function HistoricalGlyph({badge,className}:{badge:{id?:string;name:string;icon:string|null};className:string}){
 const slug=historicalBadges[badge.id || ""] || badge.name.toLowerCase().replaceAll(" ","-")
 return engraved.has(slug)?<img alt="" className={className.replace("opacity-30","")} src={"/cosmetics/svg/legacy-"+slug+(className.includes("w-6")?"-compact":"")+".svg"}/>:<BadgeIcon icon={badge.icon} className={className}/>
}
