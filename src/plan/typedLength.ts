import { mm, type Mm } from "../model/units";

const typedNumber = /^[1-9]\d*([.,]\d*)?$/;

export function typedMm(text: string): Mm | null {
  if (!typedNumber.test(text)) return null;
  const rounded = Math.round(Number(text.replace(",", ".")));
  return Number.isFinite(rounded) && rounded > 0 ? mm(rounded) : null;
}

export function typeKey(buffer: string, key: string): string | null {
  const next = buffer + key;
  return /^[0-9.,]$/.test(key) && typedNumber.test(next) ? next : null;
}
