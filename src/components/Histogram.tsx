import React, { useMemo } from 'react';
import { HistogramData } from '../types/editor';

interface HistogramProps {
  data: HistogramData;
}

function buildAreaPath(values: number[], width: number, height: number): string {
  if (values.length === 0) return '';
  const step = width / (values.length - 1);
  let d = `M 0 ${height}`;
  for (let i = 0; i < values.length; i++) {
    const x = i * step;
    const y = height - Math.min(1, values[i]) * (height - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

export const Histogram: React.FC<HistogramProps> = ({ data }) => {
  const width = 272;
  const height = 74;

  const paths = useMemo(
    () => ({
      r: buildAreaPath(data.r, width, height),
      g: buildAreaPath(data.g, width, height),
      b: buildAreaPath(data.b, width, height),
      l: buildAreaPath(data.l, width, height),
    }),
    [data]
  );

  return (
    <div className="rounded-lg bg-[#0F0F11] border border-[#232328] p-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-medium text-[#9A9AA3]">Histogram</span>
        <span className="font-mono text-[10px] text-[#71717A] tabular-nums">RGB · Luma</span>
      </div>
      <div className="relative w-full h-[74px] overflow-hidden rounded-sm bg-[#09090B]">
        {/* Subtle exposure zone hairlines */}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full block"
          aria-label="Live RGB and luminance histogram"
        >
          <line x1={width * 0.25} y1={0} x2={width * 0.25} y2={height} stroke="#1F1F24" strokeWidth={1} />
          <line x1={width * 0.5} y1={0} x2={width * 0.5} y2={height} stroke="#1F1F24" strokeWidth={1} />
          <line x1={width * 0.75} y1={0} x2={width * 0.75} y2={height} stroke="#1F1F24" strokeWidth={1} />

          <g style={{ mixBlendMode: 'screen' }}>
            <path d={paths.r} fill="rgba(239, 68, 68, 0.42)" />
            <path d={paths.g} fill="rgba(34, 197, 94, 0.38)" />
            <path d={paths.b} fill="rgba(59, 130, 246, 0.44)" />
          </g>
          <path d={paths.l} fill="rgba(244, 244, 245, 0.14)" stroke="rgba(244, 244, 245, 0.4)" strokeWidth={0.8} />
        </svg>
      </div>
    </div>
  );
};
