import { SkeletonCard, SkeletonRows, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Sổ nợ while it loads: the two totals and the person list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="mx-4 grid grid-cols-2 gap-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonRows rows={3} className="mt-4" />
    </SkeletonScreen>
  );
}
