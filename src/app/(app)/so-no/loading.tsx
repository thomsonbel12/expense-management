import { SkeletonCell, SkeletonRows, SkeletonScreen, SkeletonTitle } from "@/components/ui/Skeleton";

/** Sổ nợ while it loads: the two totals and the person list. */
export default function Loading() {
  return (
    <SkeletonScreen>
      <SkeletonTitle />
      <div className="mx-6 grid grid-cols-2 border-b border-rule [&>div+div]:border-l [&>div+div]:border-rule [&>div+div]:pl-4">
        <SkeletonCell />
        <SkeletonCell />
      </div>
      <SkeletonRows rows={3} />
    </SkeletonScreen>
  );
}
