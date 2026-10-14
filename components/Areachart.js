"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts";

/**
 * Gradient area chart on plain Apache ECharts.
 *
 * Props:
 *  - data:     array of row objects
 *  - series:   [{ key, label, color }]
 *  - xKey:     key used for the x axis categories
 *  - stacked:  stack the areas
 *  - loading:  show the loading spinner
 *  - formatX:  (value) => string for axis labels
 *  - height:   number (px)
 */
export default function AreaChart({
  data = [],
  series = [],
  xKey = "period",
  stacked = false,
  loading = false,
  formatX = (v) => v,
  height = 360,
}) {
  const el = useRef(null);
  const chart = useRef(null);

  // init / dispose
  useEffect(() => {
    chart.current = echarts.init(el.current, null, { renderer: "canvas" });
    const ro = new ResizeObserver(() => chart.current?.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, []);

  // render
  useEffect(() => {
    const c = chart.current;
    if (!c) return;

    if (loading && data.length === 0) {
      c.showLoading({
        text: "",
        color: "#b9d63b",
        maskColor: "rgba(0,0,0,0)",
      });
    } else {
      c.hideLoading();
    }

    const muted = "rgba(255,255,255,0.45)";

    c.setOption(
      {
        animationDuration: 600,
        grid: { left: 8, right: 16, top: 48, bottom: 76, containLabel: true },
        legend: {
          top: 0,
          right: 0,
          icon: "circle",
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { color: "rgba(255,255,255,0.65)", fontSize: 12 },
          inactiveColor: "rgba(255,255,255,0.2)",
        },
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(18,18,22,0.92)",
          borderColor: "rgba(255,255,255,0.1)",
          textStyle: { color: "#fff", fontSize: 12 },
          axisPointer: {
            type: "line",
            lineStyle: { color: "rgba(255,255,255,0.2)", type: "dashed" },
          },
          formatter: (params) => {
            if (!params?.length) return "";
            const rows = params
              .map(
                (p) =>
                  `<div style="display:flex;justify-content:space-between;gap:20px;margin-top:4px">
                     <span>${p.marker}${p.seriesName}</span>
                     <b>${Number(p.value).toLocaleString("en-IN")}</b>
                   </div>`
              )
              .join("");
            return `<div style="font-weight:600">${formatX(params[0].axisValue)}</div>${rows}`;
          },
        },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: data.map((d) => d[xKey]),
          axisLine: { lineStyle: { color: "rgba(255,255,255,0.1)" } },
          axisTick: { show: false },
          axisLabel: { color: muted, formatter: (v) => formatX(v) },
        },
        yAxis: {
          type: "value",
          minInterval: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: muted },
          splitLine: {
            lineStyle: { color: "rgba(255,255,255,0.07)", type: "dashed" },
          },
        },
        dataZoom: [
          { type: "inside" },
          {
            type: "slider",
            height: 28,
            bottom: 8,
            borderColor: "rgba(255,255,255,0.1)",
            backgroundColor: "rgba(255,255,255,0.03)",
            fillerColor: "rgba(185,214,59,0.15)",
            handleStyle: { color: "#b9d63b", borderColor: "#b9d63b" },
            moveHandleStyle: { color: "rgba(255,255,255,0.2)" },
            dataBackground: {
              lineStyle: { color: "rgba(255,255,255,0.15)" },
              areaStyle: { color: "rgba(255,255,255,0.05)" },
            },
            textStyle: { color: muted },
            labelFormatter: (_, s) => formatX(s),
          },
        ],
        series: series.map((s) => ({
          name: s.label,
          type: "line",
          smooth: 0.3,
          symbol: "circle",
          symbolSize: 6,
          showSymbol: false,
          stack: stacked ? "total" : undefined,
          data: data.map((d) => d[s.key] ?? 0),
          lineStyle: { width: 1.5, color: s.color },
          itemStyle: { color: s.color },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: s.color + "66" },
              { offset: 1, color: s.color + "05" },
            ]),
          },
          emphasis: { focus: "series" },
        })),
      },
      true // replace, so toggling stacked / filters never leaves stale options
    );
  }, [data, series, xKey, stacked, loading, formatX]);

  return <div ref={el} style={{ height, width: "100%" }} />;
}