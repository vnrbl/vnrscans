import { LeaderboardClient } from "./LeaderboardClient";
export const metadata = {
  title: "Leaderboards · VNRScans",
  description: "Verified reader, completion and achievement standings.",
};
export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
