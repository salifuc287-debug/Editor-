import React from 'react';

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  bipolar?: boolean;
  suffix?: string;
  trackGradient?: string;
  onChange: (value: number) => void;
  onCommit?: () => void;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue = 0,
  bipolar = min < 0 && max > 0,
  suffix = '',
  trackGradient,
  onChange,
  onCommit,
}) => {
  const range = max - min;
  const pct = ((value - min) / range) * 100;
  const zeroPct = ((0 - min) / range) * 100;
  const isModified = value !== defaultValue;

  const fillLeft = bipolar ? Math.min(zeroPct, pct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;

  return (
    <div
      className="group select-none py-1"
      onDoubleClick={() => {
        if (value !== defaultValue) {
          onChange(defaultValue);
          onCommit?.();
        }
      }}
    >
      <div className="flex items-center justify-between mb-1">
        <button
          type="button"
          onClick={() => {
            if (isModified) {
              onChange(defaultValue);
              onCommit?.();
            }
          }}
          title={isModified ? `Click to reset ${label}` : label}
          className={`text-xs transition-colors whitespace-nowrap shrink-0 text-left ${
            isModified
              ? 'text-[#F4F4F5] font-medium hover:text-[#F2B705]'
              : 'text-[#A1A1AA] group-hover:text-[#D4D4D8]'
          }`}
        >
          {label}
        </button>
        <span
          className={`font-mono text-[11px] tabular-nums ${
            isModified ? 'text-[#F2B705]' : 'text-[#71717A]'
          }`}
        >
          {value > 0 && bipolar ? `+${value}` : value}
          {suffix}
        </span>
      </div>

      <div className="relative h-[22px] flex items-center">
        {/* Base rail */}
        <div
          className="absolute inset-x-0 h-[2px] rounded-full pointer-events-none"
          style={{
            background: trackGradient ?? '#2A2A31',
          }}
        />
        {/* Active segment fill */}
        {!trackGradient && (
          <div
            className="absolute h-[2px] rounded-full pointer-events-none transition-colors"
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              backgroundColor: isModified ? '#F2B705' : '#52525B',
            }}
          />
        )}
        {/* Center zero tick for bipolar tracks */}
        {bipolar && (
          <div
            className="absolute w-[1px] h-[6px] bg-[#52525B] pointer-events-none"
            style={{ left: `${zeroPct}%`, transform: 'translateX(-0.5px)' }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          onMouseUp={() => onCommit?.()}
          onTouchEnd={() => onCommit?.()}
          onKeyUp={() => onCommit?.()}
          className="studio-range relative z-10"
        />
      </div>
    </div>
  );
};
