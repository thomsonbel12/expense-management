import { Bone, SkeletonCard, SkeletonRows, SkeletonScreen } from "@/components/ui/Skeleton";

/** One debt while it loads: the amount, the terms and the history. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <div className="px-6 pb-4 pt-[calc(1.5rem+env(safe-area-inset-top))]">
        <Bone className="h-6 w-20 rounded-full" />
        <Bone className="mt-3 h-9 w-32 rounded-xl" />
        <Bone className="mt-3 h-11 w-52 rounded-xl" />
      </div>
      <SkeletonCard className="mx-4 mt-1" lines={3} />
      <SkeletonRows rows={2} className="mt-4" />
    </SkeletonScreen>
  );
}
