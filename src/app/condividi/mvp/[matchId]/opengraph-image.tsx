import { MvpShareImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse, SHARE_CARD_SIZE } from "@/features/share/server/share-card-response";
import {
  getPublicMvpShare,
  prepareShareCardSponsorLogo,
} from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

type ImageProps = { params: Promise<{ matchId: string }> };

const FALLBACK = {
  kind: "mvp" as const,
  homeTeam: "Leonessa Cup",
  awayTeam: "-",
  initials: "LC",
  jerseyNumber: null,
  schoolShortName: "LC",
  schoolPrimaryColor: "#305cff",
};

export default async function MvpOpenGraphImage({ params }: ImageProps) {
  const { matchId } = await params;
  const card = await getPublicMvpShare(matchId);
  const data = card ?? FALLBACK;
  let prepared = data;
  try {
    prepared = await prepareShareCardSponsorLogo(data);
  } catch {
    prepared = data;
  }
  return createShareCardImageResponse(<MvpShareImage data={prepared} />);
}
