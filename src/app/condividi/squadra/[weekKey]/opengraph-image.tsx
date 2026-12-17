import { TeamWeekShareImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse, SHARE_CARD_SIZE } from "@/features/share/server/share-card-response";
import { getPublicTeamWeekShare } from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

type ImageProps = { params: Promise<{ weekKey: string }> };

const FALLBACK = {
  kind: "team-week" as const,
  weekLabel: "Leonessa Cup",
  players: [{ initials: "LC", jerseyNumber: null, schoolShortName: "LC", schoolPrimaryColor: "#305cff", role: "CEN" }],
};

export default async function TeamWeekOpenGraphImage({ params }: ImageProps) {
  const { weekKey } = await params;
  const card = await getPublicTeamWeekShare(decodeURIComponent(weekKey));
  return createShareCardImageResponse(<TeamWeekShareImage data={card ?? FALLBACK} />);
}
