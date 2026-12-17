import { Bone, SkeletonCard, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Lịch while it loads: the month strip and the month grid. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle wide />
      <SkeletonCard className="mx-4 -mt-0.5" />
      <div className="glass-list mx-4 mt-5 grid grid-cols-7 gap-2 rounded-panel p-3">
        {Array.from({ length: 35 }, (_, i) => (
          <Bone key={i} className="h-14 rounded-control" />
        ))}
      </div>
    </SkeletonScreen>
  );
}
