import { TEMPLATE_CONFIG } from "@/config/template";

/** Site branding (driven by NEXT_PUBLIC_SITE_NAME / src/config/template.ts) */
export const SITE_NAME = TEMPLATE_CONFIG.siteName;

export function pageTitle(suffix: string) {
  return `${suffix} — ${SITE_NAME}`;
}
