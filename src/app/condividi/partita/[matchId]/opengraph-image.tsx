import { MatchShareImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse, SHARE_CARD_SIZE } from "@/features/share/server/share-card-response";
import { getPublicMatchShare } from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

type ImageProps = { params: Promise<{ matchId: string }> };

const FALLBACK_MATCH = {
  kind: "match" as const,
  homeTeam: "Leonessa Cup",
  awayTeam: "-",
  homeScore: 0,
  awayScore: 0,
  competition: "Leonessa Cup",
  status: "SCHEDULED" as const,
  startAt: "2026-01-01T18:00:00.000Z",
};

export default async function PublicMatchOpenGraphImage({ params }: ImageProps) {
  const { matchId } = await params;
  const match = await getPublicMatchShare(matchId);
  return createShareCardImageResponse(<MatchShareImage data={match ?? FALLBACK_MATCH} />);
}
