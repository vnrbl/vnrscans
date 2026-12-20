export interface ChapterInfo {
  title: string;
  url: string;
  chapterNumber: number;
  isLocked?: boolean;
  releasedAt?: string | null;
}
