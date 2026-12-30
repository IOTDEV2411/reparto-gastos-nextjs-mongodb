import { z } from "zod";

export const GROUP_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const OBJECT_ID_HEX_REGEX = /^[a-fA-F0-9]{24}$/;
export const MAX_EXPENSE_CENTS = 100_000_000; // 1.000.000,00 €

const EURO_AMOUNT_REGEX = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Normaliza cualquier texto a un slug seguro en minúsculas, sin diacríticos
 * y con separadores colapsados a un único guion.
 */
export function normalizeGroupSlug(raw: string): string {
  return raw
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Normaliza el nombre de un miembro para evitar duplicados por mayúsculas
 * o espacios sobrantes dentro del mismo grupo.
 */
export function normalizeMemberName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Limpia el nombre visible de un miembro conservando mayúsculas originales.
 */
export function cleanDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/**
 * Parsea un importe en euros a céntimos enteros mediante validación estricta
 * de cadena/regex (sin aritmética flotante `parseFloat * 100`).
 *
 * Acepta punto o coma decimal con hasta 2 decimales ("19.99" -> 1999,
 * "10,5" -> 1050, "10" -> 1000). Rechaza vacíos, cero, negativos, notación
 * científica, separadores de miles ambiguos, decimales sueltos ("10.", ".50")
 * y valores superiores a `MAX_EXPENSE_CENTS`.
 */
export function parseEuroToCents(raw: string): number | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (!EURO_AMOUNT_REGEX.test(trimmed)) {
    return null;
  }

  const [integerPartRaw, fractionalPartRaw = ""] = trimmed.split(/[.,]/);
  const normalizedInt = integerPartRaw.replace(/^0+(?=\d)/, "");
  const paddedFraction = fractionalPartRaw.padEnd(2, "0");

  // MAX_EXPENSE_CENTS = 100_000_000 (1.000.000,00 € -> máximo 7 dígitos enteros).
  // Comprobar longitud evita cualquier riesgo de desbordamiento sin usar BigInt.
  if (normalizedInt.length > 7) {
    return null;
  }

  const cents = Number(normalizedInt) * 100 + Number(paddedFraction);
  if (cents <= 0 || cents > MAX_EXPENSE_CENTS) {
    return null;
  }

  return cents;
}

export const strictGroupSlugSchema = z
  .string({ error: "El nombre del grupo es obligatorio." })
  .min(2, "El nombre del grupo debe tener al menos 2 caracteres válidos.")
  .max(64, "El nombre del grupo no puede superar los 64 caracteres.")
  .regex(
    GROUP_SLUG_REGEX,
    "El nombre del grupo solo puede contener letras minúsculas, números y guiones.",
  );

export const groupSlugSchema = z
  .string({ error: "El nombre del grupo es obligatorio." })
  .transform(normalizeGroupSlug)
  .pipe(strictGroupSlugSchema);

export const groupDescriptionSchema = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(
    z
      .string()
      .max(200, "La descripción no puede superar los 200 caracteres."),
  );

export const memberNameSchema = z
  .string({ error: "El nombre del miembro es obligatorio." })
  .transform(cleanDisplayName)
  .pipe(
    z
      .string()
      .min(1, "El nombre del miembro es obligatorio.")
      .max(60, "El nombre del miembro no puede superar los 60 caracteres."),
  );

export const objectIdSchema = z
  .string({ error: "El identificador es obligatorio." })
  .trim()
  .regex(OBJECT_ID_HEX_REGEX, "El identificador no tiene un formato válido.");

export const expenseDescriptionSchema = z
  .string({ error: "La descripción del gasto es obligatoria." })
  .transform(cleanDisplayName)
  .pipe(
    z
      .string()
      .min(1, "La descripción del gasto es obligatoria.")
      .max(120, "La descripción del gasto no puede superar los 120 caracteres."),
  );

export const expenseAmountSchema = z
  .string({ error: "El importe es obligatorio." })
  .transform((raw, ctx) => {
    const cents = parseEuroToCents(raw);
    if (cents === null) {
      ctx.addIssue({
        code: "custom",
        message:
          "Introduce un importe válido mayor que 0 en euros (hasta 2 decimales, p. ej. 19,99 o 19.99; máx. 1.000.000,00 €).",
      });
      return z.NEVER;
    }
    return cents;
  });

export const createGroupInputSchema = z.object({
  name: z
    .string({ error: "El nombre del grupo es obligatorio." })
    .transform(cleanDisplayName)
    .pipe(
      z
        .string()
        .min(2, "El nombre del grupo debe tener al menos 2 caracteres.")
        .max(64, "El nombre del grupo no puede superar los 64 caracteres."),
    ),
  description: groupDescriptionSchema,
}).transform((data, ctx) => {
  const slug = normalizeGroupSlug(data.name);
  const slugCheck = groupSlugSchema.safeParse(slug);
  if (!slugCheck.success) {
    for (const issue of slugCheck.error.issues) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: issue.message,
      });
    }
    return z.NEVER;
  }

  return {
    name: data.name,
    slug: slugCheck.data,
    description: data.description,
  };
});

export const findGroupInputSchema = z.object({
  groupName: groupSlugSchema,
});

export const addMemberInputSchema = z.object({
  groupId: objectIdSchema,
  name: memberNameSchema,
});

export const addExpenseInputSchema = z.object({
  groupId: objectIdSchema,
  description: expenseDescriptionSchema,
  amount: expenseAmountSchema,
  paidBy: objectIdSchema,
});

export const deleteExpenseInputSchema = z.object({
  groupId: objectIdSchema,
  expenseId: objectIdSchema,
});

export interface FormattedValidationError {
  message: string;
  fieldErrors: Record<string, string[]>;
}

/**
 * Convierte un `ZodError` de Zod v4 en un resumen amigable y un mapa plano
 * `fieldErrors` para mostrar errores inline por campo en la UI.
 */
export function formatZodError(error: z.ZodError): FormattedValidationError {
  const flattened = z.flattenError(error);
  const fieldErrors: Record<string, string[]> = {};

  for (const [field, messages] of Object.entries(flattened.fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      fieldErrors[field] = messages;
    }
  }

  const firstFieldMessage = Object.values(fieldErrors)[0]?.[0];
  const message =
    flattened.formErrors[0] ??
    firstFieldMessage ??
    "Revisa los datos introducidos en el formulario.";

  return { message, fieldErrors };
}
