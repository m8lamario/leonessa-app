import { WeekPlayerShareImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse, SHARE_CARD_SIZE } from "@/features/share/server/share-card-response";
import { getPublicWeekPlayerShare } from "@/features/share/server/share-card-service";

export const runtime = "nodejs";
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
  return createShareCardImageResponse(<WeekPlayerShareImage data={card ?? FALLBACK} />);
}
