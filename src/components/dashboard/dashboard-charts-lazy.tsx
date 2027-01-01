"use client";

import dynamic from "next/dynamic";
import type { DashboardChartsProps } from "@/components/dashboard/dashboard-charts";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

const LazyCharts = dynamic(
  () => import("@/components/dashboard/dashboard-charts").then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-4 xl:grid-cols-12">
        <LoadingSkeleton className="h-[290px] w-full rounded-xl xl:col-span-5" />
        <LoadingSkeleton className="h-[290px] w-full rounded-xl xl:col-span-4" />
        <LoadingSkeleton className="h-[290px] w-full rounded-xl xl:col-span-3" />
      </div>
    ),
  }
);

export function DashboardChartsLazy(props: DashboardChartsProps) {
  return <LazyCharts {...props} />;
}
