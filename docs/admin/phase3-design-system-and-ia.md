# Phase 3 & Phase 4 — Enterprise Admin Design System, Figma Spec & Navigation Architecture

## 1. Figma Design File & Import-Ready Handoff
- **Created Figma Design File:** `VNRScans Enterprise Admin Studio (admin.vnrscans.com)` — https://www.figma.com/design/uHyjoxsCE3trL1bwEiDM3X (`fileKey: uHyjoxsCE3trL1bwEiDM3X`, session `3a897c71-a224-4508-9b4f-dd0bb7cebdc0`).
- **Capability Transparency:** File creation (`create_new_file`) and session initialization (`create_session`) succeeded on the connected `zer0` Figma team (`team::1495840920191518609`), after which the account reached Figma's Starter-plan MCP tool call limit (`You've reached the Figma MCP tool call limit on the Starter plan`). Per the honest capability contract (never require paid upgrades or fabricate canvas edits), we authored:
  1. **W3C Design Tokens (`Admin Dark` & `Admin Light` modes + CSS `var(--adm-*)` syntax):** [admin-design-tokens.w3c.json](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/admin/figma/admin-design-tokens.w3c.json) — directly importable into Figma Variables / Tokens Studio.
  2. **Editable Vector Layout Blueprints (`1440px` Desktop Split-Pane + `390px` Mobile Stacked Workspace):** [admin-studio-wireframes.svg](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/admin/figma/admin-studio-wireframes.svg) — drag-and-drop onto the Figma canvas as editable vector/text layers.
  3. **Production CSS Implementation:** [admin-studio.css](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/styles/admin-studio.css), [AdminThemeContext.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/admin/enterprise/AdminThemeContext.tsx), [AdminPrimitives.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/admin/enterprise/AdminPrimitives.tsx), and [AdminCommandPalette.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/admin/enterprise/AdminCommandPalette.tsx).

## 2. Typography & Color Token System
- **UI Sans:** `Inter Variable` (`var(--font-inter)`), cleanly resetting `h1`–`h6` so reader display serifs (`Cormorant Garamond`, `Cinzel`, `Fraunces`) never leak into `admin.vnrscans.com`.
- **Technical Mono:** `JetBrains Mono` (`var(--font-jetbrains-mono)`) exclusively for UUIDs, slugs, R2 object keys, SHA-256 hashes, lock tokens, and UTC timestamps.
- **Responsive Type Scale (`rem` + `tabular-nums`):**
  - Page title: `24px` mobile → `30px` desktop (`clamp(1.5rem, 1.35rem + 0.65vw, 1.875rem)`), weight `650`.
  - Section title: `18px–21px` (`clamp(1.125rem, 1.05rem + 0.3vw, 1.3125rem)`), weight `600`.
  - Subsection: `17px` (`1.0625rem`), weight `600`.
  - Body / Navigation / Data Tables / Buttons: `14px–14.5px` (`0.875rem–0.90625rem`), line-height `1.5`.
  - Form Inputs: `16px` (`1rem`) on mobile (`< 768px`, preventing iOS zoom) and `14px` (`0.875rem`) on desktop.
  - Supporting Metadata Floor: `12.5px` (`0.78125rem`) — microscopic `9px–10px` functional labels removed.
  - KPI Numbers: `28px–34px` (`clamp(1.75rem, 1.55rem + 0.8vw, 2.125rem)`), weight `700`, `font-variant-numeric: tabular-nums`.
- **Independent Admin Theme Modes:** `Admin Dark` (`#0b0d12` canvas / `#131720` surface / `#3b82f6` cobalt accent), `Admin Light` (`#f8fafc` canvas / `#ffffff` surface / `#2563eb` cobalt accent), and `System`, stored in `mommyscans_admin_ui_theme_v1` independently of the public reader's 19 aesthetic themes.

## 3. Seven-Group Information Architecture (`admin.vnrscans.com`)

| Work Group | Subdomain Path | Internal App Route | Allowed Roles | Authoritative Backing Tables |
| :--- | :--- | :--- | :--- | :--- |
| **1. Overview** | `/` | `/admin` | `admin`, `moderator`, `uploader` | `series`, `chapters`, `reports`, `vip_subscriptions`, `admin_activity_logs` |
| **2. Content Studio** | `/series` | `/admin/series` | `admin`, `moderator`, `uploader` | `series`, `series_genres`, `series_tags`, `series_covers`, `chapters` |
| | `/series/[id]` | `/admin/series/[id]` | `admin`, `moderator`, `uploader` | Full 6-tab Series Workspace with optimistic lock & `recycle_bin` archive |
| | `/chapters` | `/admin/chapters` | `admin`, `moderator`, `uploader` | `chapters`, `chapter_pages`, `recycle_bin` (revision snapshots) |
| | `/upload` | `/admin/upload` | `admin`, `moderator`, `uploader` | R2 `vnrscans-media`, `chapters`, `chapter_pages`, `profiles` (staff) |
| | `/pipeline` | `/admin/pipeline` | `admin`, `moderator`, `uploader` | `chapters` (`raw`, `translating`, `redrawing`, `typesetting`, `qc`, `scheduled`) |
| | `/novels` | `/admin/novels` | `admin`, `moderator`, `uploader` | `series` (`type='novel'`), `chapters` (`content` prose) |
| | `/media` | `/admin/media` | `admin`, `moderator`, `uploader` | R2 bucket objects, `series_covers`, `chapter_pages` |
| | `/taxonomy` | `/admin/taxonomy` | `admin`, `moderator`, `uploader` | `genres`, `tags`, `series` creator aggregates |
| | `/integrity` | `/admin/integrity` | `admin`, `moderator`, `uploader` | Cached SHA-256 content-integrity & DB counter discrepancy engine |
| **3. Presentation / CMS** | `/presentation` | `/admin/presentation` | `admin` | `site_settings`, `carousel_items`, `announcements` |
| **4. Community** | `/community` | `/admin/community` | `admin`, `moderator` | `profiles`, `user_roles`, `custom_roles`, `role_permissions`, `reports`, `comments`, `series_requests` |
| **5. Progression & Cosmetics** | `/progression` | `/admin/progression` | `admin` | `cosmetic_items`, `user_cosmetics`, `user_equipped_cosmetics`, `reading_progress`, `profiles` |
| **6. Commerce** | `/commerce` | `/admin/commerce` | `admin` | `vip_plans`, `vip_subscriptions`, `site_settings.features.paymentGateways` (sandbox-safe) |
| **7. Operations** | `/operations` | `/admin/operations` | `admin` | `site_import_jobs`, `recycle_bin`, `admin_activity_logs`, Next.js ISR cache revalidation |

*Compatibility redirects preserved:* `/catalog` → `/series`, `/team` → `/community`, `/settings` → `/presentation`, `/cosmetics` → `/progression`, `/vip` → `/commerce`.
