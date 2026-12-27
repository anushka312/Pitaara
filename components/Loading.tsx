export interface LoadingProps {
  label?: string;
}

export function Loading({ label = "Loading..." }: LoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3.5 py-12 text-muted"
    >
      <div className="relative flex h-11 w-11 items-center justify-center">
        <span
          className="absolute inset-0 rounded-full border-[3px] border-plum/15 border-t-plum animate-spin"
          aria-hidden="true"
        />
        <span className="h-2.5 w-2.5 rounded-full bg-marigold" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold tracking-tight">{label}</p>
    </div>
  );
}
