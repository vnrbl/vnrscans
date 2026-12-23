// Isolated visual fixture. No running app, credentials or writes to a remote service.
const fs = require("node:fs"),
  path = require("node:path"),
  esbuild = require("esbuild"),
  { chromium } = require("playwright");
const out = "docs/cosmetics/atelier/";
fs.mkdirSync(out, { recursive: true });
const entry = String.raw`
import {QueryClientProvider,QueryClient} from "@tanstack/react-query"
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnMount:false}}})
import PublicPage from "@/app/user/[username]/UserProfileContent"
import {LatestCommentsSection} from "@/components/home/LatestCommentsSection" 
import React from 'react'
import {createRoot} from 'react-dom/client'
import {ProfileStudio} from '@/components/profile/ProfileStudio'
import * as C from '@/lib/cosmetics/catalog'
import * as A from '@/lib/achievements/catalog'
import {SITE_COLOR_THEMES as themes} from "@/config/themes"
import * as Art from '@/components/cosmetics/CosmeticArt'
const equipped={...C.DEFAULT_EQUIPPED_COSMETICS,avatarDecorationId:'deco-vip-jade-insignia',profileFrameId:'frame-jade-archive',nameplateId:'nameplate-vip-jade',titleId:'title-vip-supporter',tagId:'tag-vip-supporter',featuredBadgeIds:['badge-vip-jade','badge-vip-patron-seal']}
const ctx={unlockedAchievementSlugs:new Set(['first-chapter','archive-initiate','genre-wanderer']),explicitEntitlementIds:new Set(),activeVipTier:'supporter'}
window.fetch=async(url,opts)=>new Response(JSON.stringify({userId:'test',migrationActive:true,roles:[],strippedOnLoad:[],equipped:opts?.body?JSON.parse(opts.body):equipped,stats:{},vip:{tier:'supporter',isVip:true},catalog:C.COSMETIC_CATALOG.map(i=>({...i,...C.evaluateCosmeticEligibility(i,ctx)})),achievements:A.evaluateAchievementsForStats({uniqueChapters:16,uniqueSeries:4,distinctGenres:6,dataAvailable:true,snapshotAt:"2026-12-23"},new Map())}))
window.theme=k=>{
 const t=themes[k],el=document.documentElement;el.dataset.themeMode=t.mode;el.dataset.colorTheme=k;
 for(const [key,v] of Object.entries({background:t.bg,foreground:t.fg,'surface-1':t.surface,'surface-2':t.surfaceElevated,'muted-foreground':t.fgMuted,'text-secondary':t.fgSecondary,border:t.border,'border-subtle':t.borderSubtle,'accent-text':t.accentText}))el.style.setProperty('--'+key,v)
}
window.theme('obsidian')
window.themes=Object.keys(themes)
const me={displayName:'Shiori',username:'shiori',avatarUrl:'/cosmetics/fox.svg'}
const reader={user_id:'design',username:'shiori',display_name:'Shiori',avatar_url:'/cosmetics/fox.svg',profile_visibility:'public',show_achievements:true,show_statistics:false,bio:'Here for slow burns, ancient libraries and impossible endings.',created_at:'2026-01-01',banner_url:'/cosmetics/horizon.svg'}
client.setQueryData(['public-profile-v2','shiori'],reader)
client.setQueryData(['public-cosmetics','design'],{equipped,roles:[]})
client.setQueryData(['outfit','design',false],equipped)
const root=createRoot(document.querySelector('main'))
window.show=(mode)=>root.render(mode==='archive'?<div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12}}>{window.archive.map(({id,frame,src,compact})=><div key={src} style={{background:'#161822',padding:15,borderRadius:12,textAlign:'center'}}><div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:32,height:148}}>{frame?[96,36].map(n=><Art.Portrait key={n} {...me} decorationId={id} size={n} staticOnly/>):[src,compact].map((s,i)=><img key={s} src={s} width={i?30:98} alt=""/>)}</div><div style={{fontSize:13}}>{id}</div></div>)}</div>:mode==='catalogue'?<div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(5,minmax(0,1fr))'}}>{[...C.COSMETIC_CATALOG,...A.ACHIEVEMENT_CATALOG.map(a=>({...a,id:a.slug,slot:'achievement_badge',assetSvg:'/cosmetics/svg/achievement-'+a.slug+'.svg'}))].map(i=><div key={i.id} style={{textAlign:'center',fontSize:12,background:'#14161b',borderRadius:12,padding:'9px 3px'}}><div className="exhibit-art" data-tone="dark"><Art.CosmeticThumbnailPreview {...me} item={i}/></div>{i.name}</div>)}{['Shadow Monarch','Binge Sovereign','Night Owl','Day-One Reader','Lore Keeper','Scanlation Patron'].map(s=><div key={s} className="exhibit-art"><Art.PresetTitle label={s}/></div>)}</div>:mode==='long'?<QueryClientProvider client={client}><ProfileStudio {...me} displayName="ShioriTheKeeperOfALibraryWithAnExtremelyLongName" username="long_long_long_long_long_username" avatarUrl={null}/></QueryClientProvider>:mode==='public'?<QueryClientProvider client={client}><PublicPage username="shiori"/></QueryClientProvider>:mode==='comments'?<QueryClientProvider client={client}><LatestCommentsSection comments={[{author:reader,id:'study',content:'The return to the archive in this chapter made me reread the opening scene.',created_at:new Date().toISOString()}]} topMembers={[{...reader,user_level:1}]}/></QueryClientProvider>:mode==='sizes'?<div style={{display:'grid',gap:84,padding:40}}>{C.COSMETIC_CATALOG.filter(i=>i.slot==='avatar_decoration'&&i.assetSvg).map(i=><div key={i.id} style={{display:'flex',alignItems:'center',gap:78}}><div style={{width:150}}>{i.name}</div>{[32,48,80,128,160].map(size=><Art.Portrait key={size} {...me} size={size} decorationId={i.id}/>)}</div>)}</div>:mode==='sets'?<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:36,padding:26}}>{['Inkbound','Crimson Chronicle','Astral Codex','Eternal Archive'].map((n,k)=><section key={n}><h2 style={{marginBottom:22}}>{n} · {['Common','Rare','Epic','Legendary'][k]}</h2><Art.ProfileCover {...me} outfit={Art.collectionOutfit(n)}/></section>)}</div>:mode==='vip'?<div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:36,padding:15}}>{Object.values(C.VIP_TIER_META).map(t=><section key={t.id}><h2 style={{marginBottom:20,textAlign:'center'}}>{t.dbName}</h2><Art.ProfileCover {...me} outfit={Art.collectionOutfit(t.dbName+' — '+t.collectionName)}/></section>)}</div>:<QueryClientProvider client={client}><ProfileStudio {...me}/></QueryClientProvider>)
window.show()
`;
async function review() {
  const css = (
    await require("postcss")([require("@tailwindcss/postcss")()]).process(
      fs.readFileSync("src/styles.css", "utf8"),
      { from: path.resolve("src/styles.css") },
    )
  ).css;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
    jsx: "automatic",
    external: ["/cosmetics/*"],
    bundle: true,
    write: false,
    outdir: "unused",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "fixture",
        setup(b) {
          b.onResolve(
            {
              filter:
                /^(next\/link|@\/components\/moments\/PublicProfileMoments|@\/hooks\/useAuth|@\/integrations\/supabase\/client)$/,
            },
            (args) => ({ path: args.path, namespace: "test" }),
          );
          b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents:
              "export const isSupabaseConfigured=()=>false;export const useAuth=()=>({user:{id:'test'}});export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}};export const PublicProfileMoments=()=>null;export default 'a'",
          }));
        },
      },
    ],
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 940 },
      reducedMotion: "reduce",
    });
    page.on("pageerror", console.error);
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.host !== "fixture.local") return route.abort();
      if (url.pathname === "/")
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><html lang="en" data-theme-mode="dark"><title>Profile Studio visual fixture</title><meta charset="utf-8"><style>' +
            css +
            ' html,body,body *{transition-duration:0s!important} body{font-family:Segoe UI,sans-serif}main{max-width:1088px;margin:12px auto;padding:0 12px}</style><body><div style="text-align:center;font-size:11px;margin:6px">Local design study · test account</div><main></main></body></html>',
        });
      const file = path.resolve("public/." + url.pathname);
      return file.startsWith(path.resolve("public") + path.sep) && fs.existsSync(file)
        ? route.fulfill({ path: file })
        : route.abort();
    });
    await page.goto("http://fixture.local");
    for (const f of bundle.outputFiles)
      if (f.path.endsWith(".css")) await page.addStyleTag({ content: f.text });
    for (const f of bundle.outputFiles)
      if (f.path.endsWith(".js")) await page.addScriptTag({ content: f.text });
    await page.waitForLoadState("networkidle");
    const snap = async (name, fullPage = false) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((i) => {
            i.loading = "eager";
            return i.decode().catch(() => console.warn(i.src));
          }),
        );
      });
      const metrics = await page.evaluate(() => [
        document.body.scrollWidth - window.innerWidth,
        [...document.images].filter((i) => !i.naturalWidth).length,
      ]);
      console.log(name, metrics);
      assert.deepEqual(metrics, [0, 0], name + " layout or image error");
      await page.screenshot({ path: out + name + ".png", fullPage });
    };
    page.setDefaultTimeout(3500);
    const assert = require("node:assert/strict");
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => {
      await button(name).click();
      await page.waitForTimeout(90);
    };
    const view = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
    };
    const show = async (mode) => {
      await page.evaluate((m) => window.show(m), mode);
      await page.waitForTimeout(175);
    };
    if (process.env.ARCHIVE_ONLY) {
      const assets = fs
        .readdirSync("public/cosmetics/svg")
        .filter((n) => n.startsWith("legacy-") && !n.includes("-compact"));
      const archive = fs
        .readFileSync(out + "archive.csv", "utf8")
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((line) => {
          const [id, type, , , src, compact] = line.split(",");
          return {
            id,
            frame: type === "avatar_frame",
            src: src.slice(6),
            compact: compact.slice(6),
          };
        })
        .concat(
          assets.map((n) => ({
            id: n.slice(7, -4),
            src: "/cosmetics/svg/" + n,
            compact: "/cosmetics/svg/" + n.replace(".svg", "-compact.svg"),
          })),
        );
      await page.evaluate((rows) => (window.archive = rows), archive);
      await show("archive");
      await snap("archive", true);
      return;
    }
    if (process.env.AUDIT_ONLY) {
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      const audit = async (label) => {
        const results = await page.evaluate(async () => {
          const report = await window.axe.run(document.querySelector(".atelier"), {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          });
          return {
            passed: report.passes.length,
            issues: report.violations.map((v) => [
              v.id,
              v.nodes.length,
              v.nodes[0].target,
              v.nodes[0].failureSummary,
            ]),
          };
        });
        console.log(label, JSON.stringify(results));
        if (results.issues.length) process.exitCode = 1;
      };
      await audit("desktop");
      const stats = await page.evaluate(() => ({
        svg: [
          ...new Set(
            performance
              .getEntriesByType("resource")
              .map((r) => new URL(r.name).pathname)
              .filter((p) => p.startsWith("/cosmetics/")),
          ),
        ],
        nodes: document.querySelectorAll(".atelier *").length,
      }));
      console.log(
        "Studio elements",
        stats.nodes,
        "distinct artwork files",
        stats.svg.length,
        "uncompressed bytes",
        stats.svg.reduce((n, p) => n + fs.statSync("public" + p).size, 0),
      );
      await click("Switch preview theme");
      await page.evaluate(() => window.theme("paper-light"));
      await page.waitForTimeout(350);
      await view(390, 844);
      await audit("phone light");
      const card = page.locator(".exhibit").filter({ hasText: "Sovereign Crest" });
      await card.focus();
      await page.keyboard.press("Enter");
      await page.locator("dialog[open]").waitFor();
      await audit("locked sheet");
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      assert.ok(await card.evaluate((el) => document.activeElement === el));
      return;
    }
    if (process.env.STATES_ONLY) {
      await show("sizes");
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = async () => new Response(null, { status: 503 });
        window.expiredInventory = async () => {
          const data = await (await original("fixture")).json();
          data.vip = { tier: null, isVip: false, expiresAt: "2021-01-01" };
          data.catalog = data.catalog.map((i) =>
            i.vipMinTier === "supporter" ? { ...i, eligible: false, reason: "expired_vip" } : i.eligibilityType === "vip" ? {...i, eligible:false, reason:"locked"} : i,
          );
          data.equipped = {
            avatarDecorationId: "deco-none",
            profileFrameId: "frame-none",
            nameplateId: "nameplate-none",
            nameStyleId: "namestyle-default",
            tagId: null,
            titleId: null,
            profileEffectId: "effect-none",
            featuredBadgeIds: [],
            hideOptionalBadges: false,
          };
          return new Response(JSON.stringify(data));
        };
      });
      await show("studio");
      await page.getByRole("alert").waitFor();
      await page.evaluate(
        () =>
          (window.fetch = () =>
            new Promise((resolve) => (window.resume = () => resolve(window.expiredInventory())))),
      );
      await click("Try again");
      await page.getByRole("status").waitFor();
      await page.evaluate(() => window.resume());
      await page.locator(".exhibit").filter({ hasText: "Expired" }).first().waitFor();
      await snap("expired");
      await click("Badges");
      for (const state of ["Unavailable", "Legacy", "Owned"])
        await page.locator(".exhibit").filter({ hasText: state }).first().waitFor();
      console.log("PASS loading, error, retry, expired, legacy, unavailable and owned states");
      return;
    }
    if (!process.env.THEMES_ONLY) {
      await snap("desktop");
      await page.locator(".exhibit").filter({ hasText: "Sovereign Crest" }).click();
      await click("Preview full set");
      assert.equal(await button("Locked").isDisabled(), true);
      await snap("locked");
      await page.keyboard.press("Escape");
      await page.locator(".exhibit").filter({ hasText: "Inkbound Brushstroke" }).click();
      await click("Try on");
      assert.equal(await button("Apply").isEnabled(), true);
      await snap("unsaved");
      await click("Cancel");
      assert.equal(await button("Apply").isDisabled(), true);
      await click("Switch preview theme");
      await page.evaluate(() => window.theme("paper-light"));
      await page.waitForTimeout(350);
      await snap("light");
      await click("Switch preview theme");
      await page.evaluate(() => window.theme("obsidian"));
      const expanded = await page.addStyleTag({
        content: ".atelier-browser{max-height:none;overflow:visible}",
      });
      for (const tab of [
        "Frames",
        "Nameplates",
        "Styles",
        "Tags",
        "Titles",
        "Badges",
        "Effects",
        "All items",
      ]) {
        await click(tab);
        await page.evaluate(() => window.scrollTo(0, 0));
        await snap(tab.toLowerCase().replace(" ", "-"), true);
      }
      await expanded.evaluate((e) => e.remove());
      await view(320, 780);
      await show("long");
      await page.waitForTimeout(300);
      await snap("narrow");
      await view(390, 844);
      await show("sizes");
      await show("studio");
      await snap("mobile");
      await page.locator(".exhibit").first().click();
      await snap("mobile-details");
      await page.keyboard.press("Escape");
      await view(1200, 540);
      for (const name of ["vip", "sets", "sizes", "public", "comments", "catalogue"]) {
        await show(name);
        await snap(name, true);
      }
      await view(390, 844);
      await show("public");
      await snap("public-mobile");
    }
    await view(1000, 800);
    await show("studio");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await show("vip");
    const count = await page.evaluate(
      () => document.getAnimations().filter((a) => a.animationName?.startsWith("folio-")).length,
    );
    assert.ok(count > 0);
    await page.waitForTimeout(1650);
    assert.equal(
      await page.evaluate(() =>
        document
          .getAnimations()
          .some((a) => a.animationName?.startsWith("folio-") && a.playState !== "finished"),
      ),
      false,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await show("studio");
    assert.equal(
      await page.evaluate(() =>
        document
          .getAnimations()
          .some((a) => a.animationName?.startsWith("folio-") && a.playState !== "finished"),
      ),
      false,
    );
    console.log("one-shot animations", count);

    for (const theme of await page.evaluate(() => window.themes)) {
      await page.evaluate((k) => window.theme(k), theme);
      await show("sizes");
      await show("studio");
      await page.waitForTimeout(90);
      await snap("theme-" + theme);
    }
  } finally {
    await browser.close();
  }
}
review().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
