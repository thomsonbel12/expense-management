"use client";

import { useSearchParams } from "next/navigation";
import { Bone, SkeletonCard, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Thống kê while it loads: the month strip, the bento tiles and the category panel. */
export default function Loading() {
  if (useSearchParams().get("v") === "nam") return <YearLoading />;
  return (
    <SkeletonScreen>
      <SkeletonTitle wide />
      <div className="space-y-4 px-4">
        <SkeletonCard />
        <div className="grid grid-cols-2 gap-3">
          <SkeletonCard className="col-span-2" />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="glass-list space-y-5 rounded-panel px-5 py-5">
          <Bone className="h-5 w-32" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Bone className="size-10 shrink-0 rounded-tile" />
              <span className="flex-1 space-y-2.5">
                <Bone className="h-4 w-1/2" />
                <Bone className="h-1.5 w-full rounded-full" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </SkeletonScreen>
  );
}

/** The Năm view: year summary panel, then the 12-tile panel. */
function YearLoading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="space-y-4 px-4">
        <SkeletonCard />
        <div className="glass-list grid grid-cols-2 gap-1 rounded-panel p-2">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex min-h-24 flex-col gap-1.5 rounded-tile px-3 py-3">
              <Bone className="h-3.5 w-16" />
              <Bone className="h-5 w-20" />
              <Bone className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonScreen>
  );
}
