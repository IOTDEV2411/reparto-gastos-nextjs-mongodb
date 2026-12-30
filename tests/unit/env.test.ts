import { describe, expect, it } from "vitest";
import { getEnv } from "@/lib/env";

describe("lib/env", () => {
  it("acepta configuración local estándar con mongodb://127.0.0.1:27017", () => {
    const env = getEnv({
      NODE_ENV: "test",
      MONGODB_URI: "mongodb://127.0.0.1:27017",
      MONGODB_DB: "reparto_gastos",
      APP_URL: "http://127.0.0.1:3000",
    });

    expect(env).toEqual({
      MONGODB_URI: "mongodb://127.0.0.1:27017",
      MONGODB_DB: "reparto_gastos",
      APP_URL: "http://127.0.0.1:3000",
    });
  });

  it("acepta URI mongodb+srv://cluster.example.com/reparto_gastos y APP_URL https", () => {
    const env = getEnv({
      NODE_ENV: "test",
      MONGODB_URI: "mongodb+srv://cluster.example.com/reparto_gastos",
      MONGODB_DB: "reparto_gastos",
      APP_URL: "https://gastos.example.com",
    });

    expect(env.MONGODB_URI).toBe(
      "mongodb+srv://cluster.example.com/reparto_gastos",
    );
    expect(env.APP_URL).toBe("https://gastos.example.com");
  });

  it("rechaza protocolo http:// en MONGODB_URI", () => {
    expect(() =>
      getEnv({
        NODE_ENV: "test",
        MONGODB_URI: "http://127.0.0.1:27017",
        MONGODB_DB: "reparto_gastos",
        APP_URL: "http://127.0.0.1:3000",
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it("rechaza APP_URL con barra final", () => {
    expect(() =>
      getEnv({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017",
        MONGODB_DB: "reparto_gastos",
        APP_URL: "http://127.0.0.1:3000/",
      }),
    ).toThrow(/APP_URL/);
  });

  it("rechaza MONGODB_DB vacío o con espacios y protocolos inválidos en APP_URL", () => {
    expect(() =>
      getEnv({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017",
        MONGODB_DB: "",
        APP_URL: "http://127.0.0.1:3000",
      }),
    ).toThrow(/MONGODB_DB/);

    expect(() =>
      getEnv({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017",
        MONGODB_DB: "reparto gastos",
        APP_URL: "http://127.0.0.1:3000",
      }),
    ).toThrow(/MONGODB_DB/);

    expect(() =>
      getEnv({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017",
        MONGODB_DB: "reparto_gastos",
        APP_URL: "ftp://127.0.0.1:3000",
      }),
    ).toThrow(/APP_URL/);
  });
});
