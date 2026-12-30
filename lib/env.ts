import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z
    .url({
      protocol: /^mongodb(?:\+srv)?$/,
      error: "MONGODB_URI debe ser una URI válida con protocolo mongodb:// o mongodb+srv://.",
    })
    .refine(
      (value) => !/\s/.test(value),
      "MONGODB_URI no puede contener espacios.",
    ),
  MONGODB_DB: z
    .string({
      error: "MONGODB_DB es obligatorio.",
    })
    .min(1, "MONGODB_DB no puede estar vacío.")
    .refine(
      (value) => !/\s/.test(value),
      "MONGODB_DB no puede contener espacios.",
    ),
  APP_URL: z
    .url({
      protocol: /^https?$/,
      error: "APP_URL debe ser una URL válida con protocolo http:// o https://.",
    })
    .refine(
      (value) => !value.endsWith("/"),
      "APP_URL no debe terminar con barra final (/).",
    ),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Lee y valida las variables de entorno bajo demanda (lazy) para no romper
 * `next build` cuando el entorno de compilación carece de variables runtime.
 */
export function getEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse({
    MONGODB_URI: source.MONGODB_URI,
    MONGODB_DB: source.MONGODB_DB,
    APP_URL: source.APP_URL,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Variables de entorno inválidas: ${details}`);
  }

  return result.data;
}
