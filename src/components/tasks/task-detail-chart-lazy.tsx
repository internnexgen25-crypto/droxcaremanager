"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export interface DailyProgressChartPoint {
  date: string;
  progress: number;
}

const LazyProgressAreaChart = dynamic(
  () =>
    import("recharts").then((recharts) => {
      const {
        Area,
        AreaChart,
        CartesianGrid,
        ResponsiveContainer,
        Tooltip,
        XAxis,
        YAxis,
      } = recharts;

      return function ProgressAreaChart({
        data,
      }: {
        data: DailyProgressChartPoint[];
      }) {
        return (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <defs>
                <linearGradient id="taskDpGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF5800" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#FF5800" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="progress"
                name="Completion %"
                stroke="#FF5800"
                strokeWidth={2}
                fill="url(#taskDpGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        );
      };
    }),
  {
    ssr: false,
    loading: () => <LoadingSkeleton className="h-[150px] w-full rounded-lg" />,
  }
);

export function TaskDetailChartLazy({
  data,
}: {
  data: DailyProgressChartPoint[];
}) {
  return <LazyProgressAreaChart data={data} />;
}
