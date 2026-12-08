import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatCount, formatPercent } from "../services/format";
import type { Prediction, Summary } from "../types/analysis";

const colors = { BENIGN: "#12b76a", ATTACK: "#f04438" };
const axis = { fill: "#5f6b7a", fontSize: 11 };
const tooltipStyle = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e7ec",
  borderRadius: 8,
  boxShadow: "0 8px 20px rgba(16, 24, 40, .08)",
  color: "#18202c",
  fontSize: 12,
};

export default function AnalysisCharts({ summary, predictions }: { summary: Summary; predictions: Prediction[] }) {
  const outcomes = [
    { name: "BENIGN", count: summary.benign_flows, rate: summary.benign_rate, fill: colors.BENIGN },
    { name: "ATTACK", count: summary.attack_flows, rate: summary.attack_rate, fill: colors.ATTACK },
  ];
  const bins = useMemo(() => {
    const ranges = ["50–60%", "60–70%", "70–80%", "80–90%", "90–100%"].map((range) => ({
      range, BENIGN: 0, ATTACK: 0,
    }));
    for (const { confidence, prediction } of predictions) {
      if (confidence !== null) {
        const bin = Math.max(0, Math.min(4, Math.floor(confidence * 10) - 5));
        ranges[bin][prediction] += 1;
      }
    }
    return ranges;
  }, [predictions]);
  const hasConfidence = bins.some((bin) => bin.BENIGN + bin.ATTACK > 0);

  return (
    <section className="chart-grid" aria-label="Prediction charts">
      <article className="panel chart-card">
        <h2>Benign vs attack</h2>
        <p>Share of analyzed flows by verdict</p>
        <div
          className="donut-chart"
          role="img"
          aria-label={`${formatCount(summary.benign_flows)} benign flows and ${formatCount(summary.attack_flows)} attack flows`}
        >
          <ResponsiveContainer width="100%" height={156} minWidth={0} initialDimension={{ width: 280, height: 156 }}>
            <PieChart>
              <Pie data={outcomes} dataKey="count" nameKey="name" innerRadius={53} outerRadius={70}
                startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false} />
              <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#18202c" }}
                formatter={(value) => formatCount(Number(value ?? 0))} />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-center" aria-hidden="true">
            <strong>{formatCount(summary.total_records)}</strong>
            <span>Total flows</span>
          </div>
        </div>
        <div className="chart-legend flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {outcomes.map(({ name, fill, count, rate }) => (
            <span key={name} title={`${formatPercent(rate)} of analyzed flows`}>
              <i style={{ background: fill }} /> {name} <b>{formatCount(count)}</b>
            </span>
          ))}
        </div>
      </article>

      <article className="panel chart-card">
        <h2>Prediction distribution</h2>
        <p>Predictions grouped by confidence</p>
        {hasConfidence ? (
          <div role="img" aria-label="Prediction counts grouped by confidence range">
            <ResponsiveContainer width="100%" height={169} minWidth={0} initialDimension={{ width: 280, height: 169 }}>
              <BarChart data={bins} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#eaecf0" strokeDasharray="3 4" />
                <XAxis dataKey="range" tick={axis} tickLine={false} axisLine={false} interval={0} tickMargin={8} />
                <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={40}
                  tickFormatter={formatCount} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#10182808" }} />
                <Bar dataKey="BENIGN" stackId="confidence" fill={colors.BENIGN} maxBarSize={23} isAnimationActive={false} />
                <Bar dataKey="ATTACK" stackId="confidence" fill={colors.ATTACK} maxBarSize={23} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="chart-empty">Confidence is unavailable for this analysis.</p>
        )}
      </article>
    </section>
  );
}
