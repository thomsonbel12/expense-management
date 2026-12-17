import { Bone, SkeletonRows, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Trang chính while it loads: the balance statement and the recent list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="mx-6 border-b-[3px] border-double border-rule pb-5 pt-6">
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
      <SkeletonRows />
    </SkeletonScreen>
  );
}
