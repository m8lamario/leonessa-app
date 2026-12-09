import { ImageResponse } from "next/og";

import { MatchShareImage } from "@/features/share/server/share-card-image";
import { getPublicMatchShare } from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type ImageProps = { params: Promise<{ matchId: string }> };

export default async function PublicMatchOpenGraphImage({ params }: ImageProps) {
  const { matchId } = await params;
  const match = await getPublicMatchShare(matchId);
  const data = match ?? {
    kind: "match" as const,
    homeTeam: "Leonessa Cup",
    awayTeam: "—",
    homeScore: 0,
    awayScore: 0,
    competition: "Leonessa Cup",
    status: "SCHEDULED" as const,
  };

  return new ImageResponse(<MatchShareImage data={data} />, size);
}
