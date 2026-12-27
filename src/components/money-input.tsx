"use client";

import { formatWholeVnd, parseMoneyVnd, POSITIVE_VND_PATTERN } from "@/lib/positive-vnd";

type Props = {
  name: string;
  defaultValue?: number | null;
  allowZero?: boolean;
  required?: boolean;
  max?: number;
  placeholder?: string;
  onAmountChange?: (value: number | null) => void;
};

export function MoneyInput({ name, onAmountChange, defaultValue, allowZero = false, required = true,
  max = Number.MAX_SAFE_INTEGER, placeholder = "Ví dụ: 50.000" }: Props) {
  const hint = `Nhập số nguyên từ ${allowZero ? 0 : 1} đến ${formatWholeVnd(max)} ₫. Ví dụ: 50.000`;
  return <input className="money-input" name={name} type="text" inputMode="numeric"
    required={required} placeholder={placeholder} title={hint}
    pattern={allowZero ? "0|" + POSITIVE_VND_PATTERN : POSITIVE_VND_PATTERN}
    defaultValue={defaultValue == null ? "" : formatWholeVnd(defaultValue)}
    onFocus={({ currentTarget: field }) => {
      const value = parseMoneyVnd(field.value, allowZero, max);
      if (value !== null) field.value = String(value);
    }}
    onChange={({ currentTarget: field }) => {
      onAmountChange?.(parseMoneyVnd(field.value, allowZero, max));
      field.setCustomValidity(field.value && parseMoneyVnd(field.value, allowZero, max) === null ? hint : "");
    }}
    onBlur={({ currentTarget: field }) => {
      const value = parseMoneyVnd(field.value, allowZero, max);
      if (value !== null) field.value = formatWholeVnd(value);
    }} />;
}
