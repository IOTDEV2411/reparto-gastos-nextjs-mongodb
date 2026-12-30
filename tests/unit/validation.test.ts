import { describe, expect, it } from "vitest";
import {
  MAX_EXPENSE_CENTS,
  addExpenseInputSchema,
  addMemberInputSchema,
  cleanDisplayName,
  createGroupInputSchema,
  deleteExpenseInputSchema,
  findGroupInputSchema,
  formatZodError,
  normalizeGroupSlug,
  normalizeMemberName,
  parseEuroToCents,
} from "@/lib/validation";

describe("lib/validation", () => {
  describe("parseEuroToCents", () => {
    it("convierte importes válidos con punto, coma y espacios externos sin aritmética flotante", () => {
      expect(parseEuroToCents("19.99")).toBe(1999);
      expect(parseEuroToCents("10,5")).toBe(1050);
      expect(parseEuroToCents("10")).toBe(1000);
      expect(parseEuroToCents("  0.01  ")).toBe(1);
      expect(parseEuroToCents("0012,30")).toBe(1230);
      expect(parseEuroToCents("00000010")).toBe(1000);
      expect(parseEuroToCents("1000000.00")).toBe(MAX_EXPENSE_CENTS);
    });

    it("rechaza cero, negativos, vacíos, notación científica, >2 decimales y formatos ambiguos", () => {
      const invalidInputs = [
        "",
        "   ",
        "0",
        "0.00",
        "0,0",
        "-1",
        "-10.50",
        "+10.00",
        "1.234",
        "10,999",
        "1e5",
        "1E2",
        "10.",
        "10,",
        ".50",
        ",50",
        "1.000,50",
        "1,000.50",
        "1000000.01",
        "999999999999999999999999",
        "10 €",
        "abc",
      ];

      for (const value of invalidInputs) {
        expect(parseEuroToCents(value), `debió rechazar "${value}"`).toBeNull();
      }
    });
  });

  describe("normalización de slugs y nombres de miembros", () => {
    it("normaliza tildes, eñes, símbolos y espacios a slug válido", () => {
      expect(normalizeGroupSlug("Viaje a España 2026!")).toBe(
        "viaje-a-espana-2026",
      );
      expect(normalizeGroupSlug("  Cena_Navidad --- Málaga  ")).toBe(
        "cena-navidad-malaga",
      );
      expect(normalizeGroupSlug("Árbol Ñoño")).toBe("arbol-nono");
    });

    it("normaliza nombres de miembros colapsando espacios y mayúsculas", () => {
      expect(normalizeMemberName("  Ana   María  ")).toBe("ana maría");
      expect(normalizeMemberName("ANA MARÍA")).toBe("ana maría");
      expect(cleanDisplayName("  Ana   María  ")).toBe("Ana María");
    });
  });

  describe("esquemas Zod v4 y formatZodError", () => {
    const validId = "507f1f77bcf86cd799439011";
    const otherValidId = "507f1f77bcf86cd799439022";

    it("valida creación y búsqueda de grupos", () => {
      const created = createGroupInputSchema.parse({
        name: "  Escapada Pirineos  ",
        description: "  Fin de semana rural  ",
      });
      expect(created).toEqual({
        name: "Escapada Pirineos",
        slug: "escapada-pirineos",
        description: "Fin de semana rural",
      });

      const found = findGroupInputSchema.parse({
        groupName: "Escapada Pirineos",
      });
      expect(found.groupName).toBe("escapada-pirineos");

      const invalidSymbols = createGroupInputSchema.safeParse({
        name: "!!!",
        description: "",
      });
      expect(invalidSymbols.success).toBe(false);
    });

    it("valida alta de miembro, alta de gasto y borrado de gasto con ObjectId estricto", () => {
      expect(
        addMemberInputSchema.parse({
          groupId: validId,
          name: "  Carlos   Ruiz ",
        }),
      ).toEqual({
        groupId: validId,
        name: "Carlos Ruiz",
      });

      expect(
        addExpenseInputSchema.parse({
          groupId: validId,
          description: "  Cena   italiana ",
          amount: "45,60",
          paidBy: otherValidId,
        }),
      ).toEqual({
        groupId: validId,
        description: "Cena italiana",
        amount: 4560,
        paidBy: otherValidId,
      });

      expect(
        deleteExpenseInputSchema.parse({
          groupId: validId,
          expenseId: otherValidId,
        }),
      ).toEqual({
        groupId: validId,
        expenseId: otherValidId,
      });
    });

    it("formatea errores de Zod v4 en fieldErrors legibles en español", () => {
      const parsed = addExpenseInputSchema.safeParse({
        groupId: "id-invalido",
        description: "",
        amount: "1.000,50",
        paidBy: "1234",
      });

      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        const formatted = formatZodError(parsed.error);
        expect(formatted.message.length).toBeGreaterThan(0);
        expect(formatted.fieldErrors.groupId).toBeDefined();
        expect(formatted.fieldErrors.description).toBeDefined();
        expect(formatted.fieldErrors.amount).toBeDefined();
        expect(formatted.fieldErrors.paidBy).toBeDefined();
      }
    });
  });
});
