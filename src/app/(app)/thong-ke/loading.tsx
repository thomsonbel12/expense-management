"use client";

import { useSearchParams } from "next/navigation";
import { Bone, SkeletonCell, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Thống kê while it loads: tabs, the month strip, the ruled figures and the category rows. */
export default function Loading() {
  if (useSearchParams().get("v") === "nam") return <YearLoading />;
  return (
    <SkeletonScreen>
      <SkeletonTitle wide>
        <Bone className="mt-4 h-3 w-28" />
      </SkeletonTitle>
      <SkeletonCell className="mx-6 border-b border-rule py-5" />
      <div className="mx-6 grid grid-cols-2 border-b border-rule [&>div+div]:border-l [&>div+div]:border-rule [&>div+div]:pl-4">
        <SkeletonCell />
        <SkeletonCell />
      </div>
      <div className="space-y-5 px-6 pt-8">
        <Bone className="h-5 w-32" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3.5">
            <Bone className="size-5 shrink-0" />
            <span className="flex-1 space-y-2.5">
              <Bone className="h-4 w-1/2" />
              <Bone className="h-0.5 w-full" />
            </span>
          </div>
        ))}
      </div>
    </SkeletonScreen>
  );
}

/** The Năm view: the year statement, then the 12 ruled month cells. */
function YearLoading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle>
        <Bone className="mt-4 h-3 w-28" />
      </SkeletonTitle>
      <SkeletonCell className="mx-6 border-b border-rule" lines={3} />
      <div className="mx-6 grid grid-cols-2">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="flex min-h-20 flex-col gap-2 border-b border-rule py-3 odd:border-r odd:pr-4 even:pl-4">
            <Bone className="h-3 w-16" />
            <Bone className="h-5 w-20" />
          </div>
        ))}
      </div>
    </SkeletonScreen>
  );
}
