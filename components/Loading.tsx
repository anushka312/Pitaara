export interface LoadingProps {
  label?: string;
}

export function Loading({ label = "Loading…" }: LoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 py-12 text-[#554D52]"
    >
      <span
        className="h-7 w-7 animate-spin rounded-full border-[3px] border-[#F3D9C4] border-t-[#B8430A]"
        aria-hidden="true"
      />
      <p className="text-[14px] font-medium">{label}</p>
    </div>
  );
}
