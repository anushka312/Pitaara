"use client";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Exact segmented toggle from pitaara-ui_(1).html:
 * #FBE3D6 track, 4px padding, 14px radius; active pill #351503 with white text, 40px height, 10px radius.
 */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex flex-none gap-[4px] rounded-[14px] bg-[#FBE3D6] p-[4px] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`h-[40px] flex-1 cursor-pointer rounded-[10px] border-0 px-2 text-[14px] font-semibold transition-colors ${
              active ? "bg-[#351503] text-white" : "bg-transparent text-[#1F1A1D]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
