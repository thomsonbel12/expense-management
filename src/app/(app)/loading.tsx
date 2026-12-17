import { Bone, SkeletonRows, SkeletonScreen } from "@/components/ui/Skeleton";

/** Trang chính while it loads: the balance statement and the recent list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <div className="band pt-[env(safe-area-inset-top)]">
      <div className="mx-6 pb-5 pt-5">
        <Bone className="h-3 w-28" />
        <Bone className="mt-4 h-14 w-3/5" />
        <Bone className="mt-3 h-3 w-1/2" />
        <Bone className="mt-6 h-px w-full" />
        <div className="mt-4 grid grid-cols-3 gap-4">
          {Array.from({ length: 3 }, (_, i) => (
            <span key={i} className="space-y-2">
              <Bone className="h-3 w-10" />
              <Bone className="h-4 w-14" />
            </span>
          ))}
        </div>
      </div>
      </div>
      <SkeletonRows />
    </SkeletonScreen>
  );
}
