import type { Metadata } from "next";
import UserProfileContent from "./UserProfileContent";
import { TEMPLATE_CONFIG } from "@/config/template";

type PageProps = {
  params: Promise<{ username: string }>;
};

function safeDecode(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const decoded = safeDecode(username);
  return {
    title: `${decoded}'s Profile — ${TEMPLATE_CONFIG.siteName}`,
    robots: {
      index: false,
      follow: true,
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { username } = await params;
  const decoded = safeDecode(username);
  return <UserProfileContent username={decoded} />;
}
