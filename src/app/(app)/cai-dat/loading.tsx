import { Bone, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Cài đặt while it loads: section panels with a title, a line and a control. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="glass-list mx-4 mt-4 rounded-panel p-5">
          <Bone className="h-5 w-36" />
          <Bone className="mt-3 h-4 w-4/5" />
          <Bone className="mt-4 h-11 w-full rounded-control" />
        </div>
      ))}
    </SkeletonScreen>
  );
}
