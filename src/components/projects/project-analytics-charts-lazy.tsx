"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export interface ProjectProgressChartDatum {
  date: string;
  progress: number;
  hours: number;
}

export interface ProjectContributionDatum {
  name: string;
  hours: number;
  entries: number;
}

export const ProjectProgressChartLazy = dynamic(
  () =>
    import("recharts").then((recharts) => {
      const {
        Area,
        Bar,
        CartesianGrid,
        ComposedChart,
        ResponsiveContainer,
        Tooltip,
        XAxis,
        YAxis,
      } = recharts;

      return function ProgressChart({ data }: { data: ProjectProgressChartDatum[] }) {
        return (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="projProgressGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="h" />
              <Tooltip
                contentStyle={{
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                  fontSize: "12px",
                }}
              />
              <Bar yAxisId="right" dataKey="hours" name="Hours" fill="#06B6D4" radius={[5, 5, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="progress"
                name="Progress %"
                stroke="#4F46E5"
                strokeWidth={2}
                fill="url(#projProgressGrad)"
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        );
      };
    }),
  {
    ssr: false,
    loading: () => <LoadingSkeleton className="h-60 w-full rounded-lg" />,
  }
);

export const ProjectContributionChartLazy = dynamic(
  () =>
    import("recharts").then((recharts) => {
      const { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } = recharts;

      return function ContributionChart({ data }: { data: ProjectContributionDatum[] }) {
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="hours" name="Hours Logged" fill="#4F46E5" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              <Bar dataKey="entries" name="Updates" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        );
      };
    }),
  {
    ssr: false,
    loading: () => <LoadingSkeleton className="h-60 w-full rounded-lg" />,
  }
);
