"use server";

export interface ComixExtractedMetadata {
  slug: string;
  title: string;
  description: string;
  coverUrl: string;
  alternativeTitles?: string;
  genres: string[];
  tags: string[];
  author: string;
  artist: string;
  status: string;
  type: "manhwa" | "manga" | "manhua" | "novel";
  year?: number | null;
  releaseYear?: number | null;
  [key: string]: any;
}

export async function $searchComixList(_args?: any): Promise<{ success: boolean; error?: string; results: ComixExtractedMetadata[] }> {
  return { success: false, error: "External importer disabled.", results: [] };
}
export async function $previewComixMetadata(_args?: any): Promise<any> {
  return { success: false, error: "External importer disabled." };
}
export async function $importComixMetadataToSeries(_args?: any): Promise<any> {
  return { success: false, error: "External importer disabled." };
}
