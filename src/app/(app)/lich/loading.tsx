import { Bone, SkeletonCell, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Lịch while it loads: the month strip and the ruled month grid. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle wide>
        <div className="mt-4 grid grid-cols-3 gap-4">
          <SkeletonCell className="py-0" />
          <SkeletonCell className="py-0" />
          <SkeletonCell className="py-0" />
        </div>
      </SkeletonTitle>
      <div className="mx-6 mt-4 grid grid-cols-7 border-t border-rule">
        {Array.from({ length: 35 }, (_, i) => (
          <div key={i} className="h-14 border-b border-rule px-1 pt-2">
            <Bone className="h-3.5 w-4" />
          </div>
        ))}
      </div>
    </SkeletonScreen>
  );
}
