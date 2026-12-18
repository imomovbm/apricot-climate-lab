import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useId } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/** Labelled single-choice switch (radio-like) built on Radix ToggleGroup. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-xs font-semibold text-ink-3">
        {label}
      </span>
      <ToggleGroup.Root
        type="single"
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        aria-labelledby={id}
        className="inline-flex w-fit flex-wrap gap-0.5 rounded-md border border-line-strong bg-surface p-0.5"
      >
        {options.map((o) => (
          <ToggleGroup.Item
            key={o.value}
            value={o.value}
            className="rounded-sm px-3 py-1 text-sm text-ink-2 hover:bg-accent-soft hover:text-accent data-[state=on]:bg-accent data-[state=on]:font-semibold data-[state=on]:text-on-accent"
          >
            {o.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  );
}
