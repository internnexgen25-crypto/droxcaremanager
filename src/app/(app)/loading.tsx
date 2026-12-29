import { SkeletonPulse } from "@/components/motion/motion-primitives";

export default function AppLoading() {
  return (
    <div className="space-y-6">
      {/* Hero Skeleton */}
      <SkeletonPulse className="h-36 w-full rounded-2xl" />

      {/* 4 KPI Skeletons */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
      </div>

      {/* Chart + Table Skeletons */}
      <div className="grid gap-6 xl:grid-cols-12">
        <SkeletonPulse className="h-72 w-full rounded-2xl xl:col-span-7" />
        <SkeletonPulse className="h-72 w-full rounded-2xl xl:col-span-5" />
      </div>
    </div>
  );
}
