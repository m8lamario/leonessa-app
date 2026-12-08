import { PageContainer } from "@/shared/components";
import { SkeletonList } from "@/shared/components/skeleton";

export default function Loading() {
  return (
    <PageContainer>
      <SkeletonList items={6} />
    </PageContainer>
  );
}
