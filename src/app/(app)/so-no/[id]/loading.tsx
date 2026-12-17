import { Bone, SkeletonCell, SkeletonRows, SkeletonScreen } from "@/components/ui/Skeleton";

/** One debt while it loads: the amount, the terms and the history. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <div className="border-b border-rule px-6 pb-4 pt-[calc(2rem+env(safe-area-inset-top))]">
        <Bone className="h-3 w-16" />
        <Bone className="mt-3 h-9 w-36" />
        <Bone className="mt-4 h-3 w-20" />
        <Bone className="mt-2 h-14 w-52" />
      </div>
      <SkeletonCell className="mx-6 border-b border-rule" lines={3} />
      <SkeletonRows rows={2} />
    </SkeletonScreen>
  );
}
