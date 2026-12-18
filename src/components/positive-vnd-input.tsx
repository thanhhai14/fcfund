"use client";

import { formatWholeVnd, parsePositiveVnd, POSITIVE_VND_PATTERN } from "@/lib/positive-vnd";

export function PositiveVndInput({ name, max, defaultValue }: { name: string; max: number; defaultValue?: number }) {
  const message = `Nhập số tiền nguyên từ 1 đến ${formatWholeVnd(max)} ₫.`;

  return (
    <input
      type="text"
      name={name}
      inputMode="numeric"
      pattern={POSITIVE_VND_PATTERN}
      title={message}
      required
      defaultValue={defaultValue && defaultValue > 0 ? formatWholeVnd(defaultValue) : ""}
      placeholder="Ví dụ: 50.000"
      onFocus={({ currentTarget: input }) => {
        const amount = parsePositiveVnd(input.value, max);
        if (amount !== null) input.value = String(amount);
      }}
      onChange={({ currentTarget: input }) => {
        input.setCustomValidity(input.value && parsePositiveVnd(input.value, max) === null ? message : "");
      }}
      onBlur={({ currentTarget: input }) => {
        const amount = parsePositiveVnd(input.value, max);
        if (amount !== null) input.value = formatWholeVnd(amount);
      }}
    />
  );
}
