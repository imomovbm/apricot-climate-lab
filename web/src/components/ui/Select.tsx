import { useId } from "react";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

const field = "flex flex-col gap-1 text-xs font-semibold text-ink-3";
const input =
  "h-10 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink-1 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]";

/** Labelled native select (keyboard and screen-reader behaviour come from the browser). */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "min-w-48",
}: {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={field}>
      {label}
      <select
        id={id}
        className={`${input} ${className}`}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
