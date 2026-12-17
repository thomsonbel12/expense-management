import { Bone, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Cài đặt while it loads: section titles over their rules, a line and a control. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="mx-6 mt-9">
          <div className="border-b border-rule pb-2">
            <Bone className="h-5 w-36" />
          </div>
          <Bone className="mt-3 h-4 w-4/5" />
          <Bone className="mt-4 h-12 w-full" />
        </div>
      ))}
    </SkeletonScreen>
  );
}
