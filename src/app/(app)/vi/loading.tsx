import { Bone, SkeletonCell, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Ví while it loads: the balance blocks, the two buttons and the month table as ruled bars. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="mx-6 border-b border-rule">
        <SkeletonCell lines={3} className="pb-5" />
      </div>
      <div className="mx-6 border-b border-rule">
        <SkeletonCell lines={3} className="pb-5" />
      </div>
      <div className="mx-6 mt-6 space-y-3">
        <Bone className="h-12 w-full" />
        <Bone className="h-12 w-full" />
      </div>
      <div className="mx-6 mt-8">
        <Bone className="h-6 w-48" />
        <div className="mt-4 border-t border-rule">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex min-h-11 items-center justify-between gap-4 border-b border-rule">
              <Bone className="h-3 w-8" />
              <Bone className="h-4 w-14" />
              <Bone className="h-4 w-14" />
              <Bone className="h-4 w-14" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonScreen>
  );
}
