import { Bone, SkeletonRows, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Trang chính while it loads: the hero card and the recent list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="glass-list mx-4 rounded-hero px-5 pb-5 pt-4">
        <Bone className="h-4 w-32" />
        <Bone className="mt-3 h-12 w-3/4 rounded-xl" />
        <div className="mt-4 flex gap-2">
          <Bone className="h-9 w-28 rounded-full" />
          <Bone className="h-9 w-28 rounded-full" />
        </div>
        <Bone className="mt-5 h-16 w-full rounded-xl" />
        <Bone className="mt-5 h-2 w-full rounded-full" />
      </div>
      <SkeletonRows className="mt-4" />
    </SkeletonScreen>
  );
}
