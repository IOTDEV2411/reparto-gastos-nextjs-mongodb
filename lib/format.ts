const NON_BREAKING_SPACES_REGEX = /[\u00a0\u202f]/g;

const eurFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Normaliza espacios no separables de ICU (`\u00a0` / `\u202f`) a espacio ASCII
 * para garantizar renderizado homogéneo y aserciones deterministas entre entornos.
 */
function normalizeIntlSpaces(value: string): string {
  return value.replace(NON_BREAKING_SPACES_REGEX, " ");
}

/**
 * Formatea una cantidad entera en céntimos como moneda EUR en formato `es-ES`.
 * Normaliza `-0` a `0` y sustituye `\u00a0`/`\u202f` por espacio normal.
 */
export function formatCentsEUR(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new RangeError("El importe en céntimos debe ser un número finito.");
  }

  const normalizedCents = cents === 0 ? 0 : cents;
  return normalizeIntlSpaces(eurFormatter.format(normalizedCents / 100));
}

/**
 * Formatea una fecha ISO-8601 en español (`es-ES`) fijando una zona horaria
 * explícita (por defecto `Europe/Madrid`) para evitar discrepancias entre
 * entornos locales (p. ej. UTC-5) y CI (UTC).
 */
export function formatIsoDateES(
  iso: string,
  timeZone: string = "Europe/Madrid",
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  const formatter = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  });

  return normalizeIntlSpaces(formatter.format(date));
}
