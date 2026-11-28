export type Mm = number & { readonly __brand: "Mm" };

export type Vec2 = { x: Mm; y: Mm };

export function mm(n: number): Mm {
  if (!Number.isInteger(n)) throw new RangeError(`Expected integer millimetres, got ${n}`);
  return n as Mm;
}

export function vec2(x: number, y: number): Vec2 {
  return { x: mm(x), y: mm(y) };
}
