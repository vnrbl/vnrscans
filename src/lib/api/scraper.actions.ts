"use server";

const DISABLED = { success: false as const, error: "External scraper is disabled." };

export async function $extractChaptersFromUrl(_args?: any): Promise<any> {
  return { ...DISABLED, chapters: [] };
}
export async function $extractImagesFromUrl(_args?: any): Promise<any> {
  return { ...DISABLED, images: [] };
}
export async function $syncImportSource(_args?: any): Promise<any> {
  return DISABLED;
}
export async function $syncAllSeriesImportSources(_args?: any): Promise<any> {
  return DISABLED;
}
export async function $extractCoversFromScanUrl(_args?: any): Promise<any> {
  return { ...DISABLED, covers: [] };
}
export async function $autoImportSeriesCover(_args?: any): Promise<any> {
  return DISABLED;
}
export async function $deleteChapter(_args?: any): Promise<any> {
  return DISABLED;
}
export async function $bulkDeleteChapters(_args?: any): Promise<any> {
  return DISABLED;
}
export async function $discoverNewChapters(_args?: any): Promise<any> {
  return { ...DISABLED, chapters: [] };
}
export async function $importSelectedChapters(_args?: any): Promise<any> {
  return DISABLED;
}
