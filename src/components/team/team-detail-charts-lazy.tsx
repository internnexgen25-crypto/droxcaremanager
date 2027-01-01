"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export interface TeamProjectPerfDatum {
  name: string;
  completion: number;
}

export interface TeamWorkloadDatum {
  name: string;
  assignedHours: number;
  capacity: number;
}

export const TeamProjectPerfChartLazy = dynamic(
  () =>
    import("recharts").then((recharts) => {
      const { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } = recharts;

      return function TeamPerfChart({ data }: { data: TeamProjectPerfDatum[] }) {
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="completion" name="Completion %" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={34} isAnimationActive={false} />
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

export const TeamWorkloadChartLazy = dynamic(
  () =>
    import("recharts").then((recharts) => {
      const { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } = recharts;

      return function TeamWorkloadChart({ data }: { data: TeamWorkloadDatum[] }) {
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis unit="h" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="assignedHours" name="Assigned (h)" fill="#4F46E5" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="capacity" name="Weekly Cap (h)" fill="#0D9488" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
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
