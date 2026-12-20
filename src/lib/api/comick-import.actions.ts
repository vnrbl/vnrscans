"use server";

export interface ComickExtractedMetadata {
  hid?: string;
  slug: string;
  title: string;
  description: string;
  coverUrl: string;
  altTitles?: string[];
  alternativeTitles?: string;
  genres: string[];
  tags: string[];
  author: string;
  artist: string;
  status: string;
  type?: string;
  year?: number | null;
  releaseYear?: number | null;
  [key: string]: any;
}

export async function $searchComickList(_args?: any): Promise<any> {
  return { success: false, error: "External importer disabled.", items: [] };
}
export async function $enrichComickItemDetails(_args?: any): Promise<any> {
  return { success: false, error: "External importer disabled." };
}
export async function $importComickMetadataToSeries(_args?: any): Promise<any> {
  return { success: false, error: "External importer disabled." };
}
