"use client";

import { useState } from "react";
import { DateField } from "./date-field";
import { useT } from "@/lib/i18n";

/**
 * A day with a time that may be left empty, because many records only state the
 * day. The value is YYYY-MM-DD, or YYYY-MM-DDTHH:MM when a time is given.
 */
export function DateTimeField({
  name,
  defaultValue,
  required,
  className = "",
  inputClassName,
}: {
  name: string;
  defaultValue: string;
  required?: boolean;
  className?: string;
  inputClassName: string;
}) {
  const t = useT();
  const [value, setValue] = useState(defaultValue);

  return (
    <span className={`grid gap-2 min-[420px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] ${className}`}>
      <input type="hidden" name={name} value={value} />
      <DateField
        value={value.slice(0, 10)}
        onChange={(date) => setValue(joinDateTime(date, value.slice(11)))}
        required={required}
        inputClassName={inputClassName}
      />
      <TimeInput
        label={t("Time, optional")}
        value={value.slice(11)}
        onChange={(time) => setValue(joinDateTime(value.slice(0, 10), time))}
        className={inputClassName}
      />
    </span>
  );
}

export function joinDateTime(date: string, time: string): string {
  return date && time ? `${date}T${time}` : date;
}

export function TimeInput({
  label,
  value,
  onChange,
  className,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  return (
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={className}
    />
  );
}
