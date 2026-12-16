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
      <span id={id} className="text-xs font-medium text-ink-3">
        {label}
      </span>
      <ToggleGroup.Root
        type="single"
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        aria-labelledby={id}
        className="inline-flex w-fit flex-wrap rounded-md border border-line-strong p-0.5"
      >
        {options.map((o) => (
          <ToggleGroup.Item
            key={o.value}
            value={o.value}
            className="rounded-sm px-2.5 py-1 text-sm text-ink-2 hover:text-ink-1 data-[state=on]:bg-accent-soft data-[state=on]:font-medium data-[state=on]:text-ink-1"
          >
            {o.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  );
}
