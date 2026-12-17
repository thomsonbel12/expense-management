import { Bone, SkeletonRows, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Trang chính while it loads: the hero card and the recent list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="glass-list mx-4 rounded-panel px-5 pb-4 pt-5">
        <Bone className="h-4 w-28" />
        <Bone className="mt-3 h-10 w-3/5" />
        <Bone className="mt-3 h-3 w-1/2" />
        <Bone className="mt-6 h-10 w-full" />
        <div className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-3">
          {Array.from({ length: 3 }, (_, i) => (
            <span key={i} className="space-y-2">
              <Bone className="h-3 w-10" />
              <Bone className="h-4 w-14" />
            </span>
          ))}
        </div>
      </div>
      <SkeletonRows className="mt-4" />
    </SkeletonScreen>
  );
}
