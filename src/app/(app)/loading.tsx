import { SkeletonPulse } from "@/components/motion/motion-primitives";

export default function AppLoading() {
  return (
    <div className="space-y-6">
      {/* Hero Skeleton */}
      <SkeletonPulse className="h-44 w-full rounded-3xl" />

      {/* 4 KPI Skeletons */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
        <SkeletonPulse className="h-32 w-full rounded-2xl" />
      </div>

      {/* Charts + Feed Skeletons */}
      <div className="grid gap-6 xl:grid-cols-12">
        <SkeletonPulse className="h-80 w-full rounded-2xl xl:col-span-5" />
        <SkeletonPulse className="h-80 w-full rounded-2xl xl:col-span-4" />
        <SkeletonPulse className="h-80 w-full rounded-2xl xl:col-span-3" />
      </div>
    </div>
  );
}
