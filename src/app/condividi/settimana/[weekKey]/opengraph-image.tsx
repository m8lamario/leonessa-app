import { WeekPlayerShareImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse, SHARE_CARD_SIZE } from "@/features/share/server/share-card-response";
import {
  getPublicWeekPlayerShare,
  prepareShareCardSponsorLogo,
} from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

type ImageProps = { params: Promise<{ weekKey: string }> };

const FALLBACK = {
  kind: "week-player" as const,
  weekLabel: "Leonessa Cup",
  initials: "LC",
  jerseyNumber: null,
  schoolShortName: "LC",
  schoolPrimaryColor: "#305cff",
};

export default async function WeekOpenGraphImage({ params }: ImageProps) {
  const { weekKey } = await params;
  const card = await getPublicWeekPlayerShare(decodeURIComponent(weekKey));
  const data = card ?? FALLBACK;
  let prepared = data;
  try {
    prepared = await prepareShareCardSponsorLogo(data);
  } catch {
    prepared = data;
  }
  return createShareCardImageResponse(<WeekPlayerShareImage data={prepared} />);
}
