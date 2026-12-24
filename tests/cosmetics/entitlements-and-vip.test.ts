import test from "node:test";
import assert from "node:assert/strict";
import {
  COSMETIC_CATALOG,
  COSMETIC_MAP,
  DEFAULT_EQUIPPED_COSMETICS,
  evaluateCosmeticEligibility,
  isReservedStaffLabel,
  normalizeVipTier,
  sanitizeEquippedForEligibility,
} from "../../src/lib/cosmetics/catalog";

test("Default cosmetics are always eligible for anonymous/new users", () => {
  const ctx = {
    unlockedAchievementSlugs: new Set<string>(),
    explicitEntitlementIds: new Set<string>(),
    activeVipTier: null,
  };
  for (const id of ["deco-none", "frame-none", "nameplate-none", "namestyle-default", "effect-none"]) {
    const item = COSMETIC_MAP.get(id);
    assert.ok(item, `Missing default item ${id}`);
    const res = evaluateCosmeticEligibility(item, ctx);
    assert.equal(res.eligible, true);
    assert.equal(res.source, "default");
  }
});

test("VIP tier hierarchy strictly gates Jade Insignia, Crimson Regent, Sovereign of the Archive, and shared seal", () => {
  const seal = COSMETIC_MAP.get("badge-vip-patron-seal")!;
  const jade = COSMETIC_MAP.get("deco-vip-jade-insignia")!;
  const crimson = COSMETIC_MAP.get("deco-vip-crimson-regent")!;
  const sov = COSMETIC_MAP.get("deco-vip-sovereign-archive")!;

  const none = { unlockedAchievementSlugs: new Set<string>(), explicitEntitlementIds: new Set<string>(), activeVipTier: null };
  assert.equal(evaluateCosmeticEligibility(seal, none).eligible, false);
  assert.equal(evaluateCosmeticEligibility(seal, none).reason, "expired_vip");

  const t1 = { ...none, activeVipTier: normalizeVipTier("supporter") };
  assert.equal(evaluateCosmeticEligibility(seal, t1).eligible, true);
  assert.equal(evaluateCosmeticEligibility(jade, t1).eligible, true);
  assert.equal(evaluateCosmeticEligibility(crimson, t1).eligible, false);
  assert.equal(evaluateCosmeticEligibility(sov, t1).eligible, false);

  const t2 = { ...none, activeVipTier: normalizeVipTier("empress") };
  assert.equal(evaluateCosmeticEligibility(jade, t2).eligible, true);
  assert.equal(evaluateCosmeticEligibility(crimson, t2).eligible, true);
  assert.equal(evaluateCosmeticEligibility(sov, t2).eligible, false);

  const t3 = { ...none, activeVipTier: normalizeVipTier("founder") };
  assert.equal(evaluateCosmeticEligibility(sov, t3).eligible, true);
});

test("Expired VIP gracefully strips subscription-only equipped cosmetics while keeping achievement items", () => {
  const equipped = {
    ...DEFAULT_EQUIPPED_COSMETICS,
    avatarDecorationId: "deco-vip-sovereign-archive",
    profileFrameId: "frame-vip-sovereign-archive",
    nameplateId: "nameplate-inkbound",
    tagId: "tag-vip-founder",
    titleId: "title-vip-founder",
    profileEffectId: "effect-vip-sovereign-sheen",
  };

  const ctx = {
    unlockedAchievementSlugs: new Set<string>(["first-chapter"]),
    explicitEntitlementIds: new Set<string>(),
    activeVipTier: null, // membership expired
  };

  const { sanitized, strippedIds } = sanitizeEquippedForEligibility(equipped, ctx);
  assert.equal(sanitized.avatarDecorationId, "deco-none");
  assert.equal(sanitized.profileFrameId, "frame-none");
  assert.equal(sanitized.tagId, null);
  assert.equal(sanitized.titleId, null);
  assert.equal(sanitized.profileEffectId, "effect-none");
  assert.equal(sanitized.nameplateId, "nameplate-inkbound", "Permanent achievement nameplate must persist");
  assert.equal(strippedIds.length, 5);
});

test("Reserved staff labels cannot be impersonated by decorative cosmetics", () => {
  assert.equal(isReservedStaffLabel("Admin"), true);
  assert.equal(isReservedStaffLabel("Group Lead"), true);
  assert.equal(isReservedStaffLabel("Official Moderator"), true);
  assert.equal(isReservedStaffLabel("Verified Reader"), true);
  assert.equal(isReservedStaffLabel("Sovereign of the Archive"), false);
  assert.equal(isReservedStaffLabel("Crimson Regent"), false);
  assert.equal(isReservedStaffLabel("Archive Supporter"), false);

  for (const item of COSMETIC_CATALOG) {
    if (item.displayLabel) {
      assert.equal(
        isReservedStaffLabel(item.displayLabel),
        false,
        `Catalog item ${item.id} uses reserved staff label "${item.displayLabel}"`
      );
    }
  }
});

test("Revoked entitlements override achievement or VIP eligibility", () => {
  const item = COSMETIC_MAP.get("deco-inkbound")!;
  const res = evaluateCosmeticEligibility(item, {
    unlockedAchievementSlugs: new Set(["first-chapter"]),
    explicitEntitlementIds: new Set(["deco-inkbound"]),
    revokedEntitlementIds: new Set(["deco-inkbound"]),
    activeVipTier: "founder",
  });
  assert.equal(res.eligible, false);
});

test("Admins unlock 100% of active cosmetics and can gift any paid/prestige item for free to readers", () => {
  const adminCtx = {
    unlockedAchievementSlugs: new Set<string>(),
    explicitEntitlementIds: new Set<string>(),
    activeVipTier: null,
    isAdmin: true,
  };
  const nonAdminCtx = { ...adminCtx, isAdmin: false };

  for (const item of COSMETIC_CATALOG.filter((c) => c.isActive)) {
    const adminRes = evaluateCosmeticEligibility(item, adminCtx);
    assert.equal(adminRes.eligible, true, `Admin must unlock ${item.id}`);
  }

  const paidFrame = COSMETIC_MAP.get("p-emerald-dominion-profile_frame")!;
  assert.ok(paidFrame, "Paid Doomsday Mantle frame must exist");
  assert.equal(evaluateCosmeticEligibility(paidFrame, adminCtx).eligible, true);
  assert.equal(evaluateCosmeticEligibility(paidFrame, nonAdminCtx).eligible, false);

  // Free admin gift to a regular non-admin reader unlocks the paid item immediately
  const giftedReaderCtx = {
    ...nonAdminCtx,
    explicitEntitlementIds: new Set<string>([paidFrame.id]),
  };
  const giftedRes = evaluateCosmeticEligibility(paidFrame, giftedReaderCtx);
  assert.equal(giftedRes.eligible, true);
  assert.equal(giftedRes.source, "admin_grant");

  const founderFrame = COSMETIC_MAP.get("frame-vip-sovereign-archive")!;
  assert.equal(evaluateCosmeticEligibility(founderFrame, nonAdminCtx).eligible, false);

  const equipped = {
    ...DEFAULT_EQUIPPED_COSMETICS,
    profileFrameId: "p-emerald-dominion-profile_frame",
    featuredBadgeIds: ["eternal-reader"],
  };
  assert.equal(sanitizeEquippedForEligibility(equipped, adminCtx).strippedIds.length, 0);
  assert.equal(sanitizeEquippedForEligibility(equipped, nonAdminCtx).strippedIds.length, 1);
  assert.deepEqual(sanitizeEquippedForEligibility(equipped, nonAdminCtx).sanitized.featuredBadgeIds, []);
});
