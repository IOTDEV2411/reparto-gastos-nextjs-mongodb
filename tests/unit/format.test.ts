import { describe, expect, it } from "vitest";
import { formatCentsEUR, formatIsoDateES } from "@/lib/format";

describe("lib/format", () => {
  it("formatea céntimos en EUR (es-ES) con espacio normalizado y sin -0", () => {
    expect(formatCentsEUR(0)).toBe("0,00 €");
    expect(formatCentsEUR(-0)).toBe("0,00 €");
    expect(formatCentsEUR(1999)).toBe("19,99 €");
    expect(formatCentsEUR(1050)).toBe("10,50 €");
    expect(formatCentsEUR(-333)).toBe("-3,33 €");
    expect(formatCentsEUR(1234567)).toBe("12.345,67 €");

    // Garantiza que no queden espacios no separables (\u00a0 / \u202f) de ICU.
    expect(formatCentsEUR(1999)).not.toMatch(/[\u00a0\u202f]/);
  });

  it("lanza RangeError ante valores no finitos", () => {
    expect(() => formatCentsEUR(Number.NaN)).toThrow(RangeError);
    expect(() => formatCentsEUR(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("formatea fechas ISO-8601 de forma determinista fijando timeZone explícita", () => {
    const iso = "2026-07-15T14:30:00.000Z";
    const madrid = formatIsoDateES(iso, "Europe/Madrid");
    const utc = formatIsoDateES(iso, "UTC");

    expect(madrid).toContain("15/07/2026");
    expect(madrid).toContain("16:30");
    expect(utc).toContain("15/07/2026");
    expect(utc).toContain("14:30");
    expect(madrid).not.toMatch(/[\u00a0\u202f]/);
  });

  it("devuelve la cadena original si la fecha ISO no es válida", () => {
    expect(formatIsoDateES("fecha-invalida")).toBe("fecha-invalida");
  });
});
