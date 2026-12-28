import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, BarChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { colors, directions } from "./types";
import type { State } from "./types";
echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);

export function Chart({
  labels,
  series,
  bar = false,
  band = false,
}: {
  labels: (string | number)[];
  series: { name: string; data: (number | null)[]; color?: string }[];
  bar?: boolean;
  band?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = echarts.init(ref.current!);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, []);
  useEffect(() => {
    const chart = echarts.getInstanceByDom(ref.current!)!;
    chart.setOption(
      {
        animation: false,
        color: colors,
        textStyle: { fontFamily: "Inter Variable", fontSize: 11 },
        tooltip: {
          trigger: "axis",
          valueFormatter: (v: number) =>
            v == null ? "—" : String(+v.toFixed(2)),
        },
        grid: { left: 38, right: 22, top: 12, bottom: 56 },
        legend: {
          bottom: 5,
          icon: "circle",
          itemWidth: 8,
          itemHeight: 8,
          itemGap: 18,
          textStyle: { color: "#5b677a", fontSize: 11 },
        },
        xAxis: {
          type: "category",
          data: labels,
          boundaryGap: bar,
          axisTick: { show: false },
          axisLabel: { color: "#79869c", fontSize: 10, hideOverlap: true },
          axisLine: { lineStyle: { color: "#dde3ec" } },
        },
        yAxis: {
          type: "value",
          minInterval: 1,
          axisLabel: { color: "#79869c", fontSize: 10 },
          splitLine: { lineStyle: { type: "dashed", color: "#e6ebf1" } },
        },
        series: series.map(({ name, data, color }, i) => ({
          name,
          data,
          type: bar ? "bar" : "line",
          color: color || colors[i],
          barMaxWidth: 60,
          showSymbol: labels.length < 3,
          symbolSize: 5,
          lineStyle: { width: 2 },
          ...(band && i < 2
            ? {
                stack: "range",
                silent: true,
                showSymbol: false,
                lineStyle: { width: 0 },
                areaStyle: {
                  color: i === 0 ? "transparent" : "#dfeaff",
                  opacity: 1,
                },
                tooltip: { show: false },
              }
            : {}),
        })),
      },
      true,
    );
  }, [labels, series, bar, band]);
  return <div className="chart" ref={ref} />;
}
export function Queues({ s }: { s: State }) {
  const data = s.timeline || [];
  return (
    <section className="panel">
      <div className="bar">
        Queue length<span className="ml-auto hint">Last 120 s</span>
      </div>
      {data.length ? (
        <Chart
          labels={data.map((r) => r[0] + "s")}
          series={directions.map((_, i) => ({
            name: ["North", "South", "East", "West"][i],
            data: data.map((r) => r[i + 1]),
          }))}
        />
      ) : (
        <div className="empty">
          Start a simulation to track queues by approach.
        </div>
      )}
    </section>
  );
}
