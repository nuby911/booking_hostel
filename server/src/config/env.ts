import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const DEV_FALLBACK_JWT_SECRET =
  "hostelia-dev-only-jwt-secret-change-in-production";

const emptyToUndefined = (val: unknown) => {
  if (typeof val === "string" && val.trim() === "") {
    return undefined;
  }
  return val;
};

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    CLIENT_URL: z.preprocess(
      emptyToUndefined,
      z.string().default("http://localhost:5180")
    ),

    // Database (optional in Tahap 1-2 for mock/unit tests)
    DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
    DIRECT_URL: z.preprocess(emptyToUndefined, z.string().optional()),

    // Supabase Storage (optional in Tahap 1-2)
    SUPABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
    SUPABASE_SERVICE_ROLE_KEY: z.preprocess(
      emptyToUndefined,
      z.string().optional()
    ),
    SUPABASE_STORAGE_BUCKET: z.preprocess(
      emptyToUndefined,
      z.string().default("room-images")
    ),

    // Auth
    JWT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
    JWT_EXPIRES_IN: z.preprocess(
      emptyToUndefined,
      z.string().default("24h")
    ),

    // Midtrans (optional in Tahap 1-2)
    MIDTRANS_IS_PRODUCTION: z.preprocess(
      (val) => val === true || val === "true",
      z.boolean().default(false)
    ),
    MIDTRANS_SERVER_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    MIDTRANS_CLIENT_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    MIDTRANS_SIGNATURE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

    // Google Gemini (optional in Tahap 1-2)
    GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    GEMINI_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().default("gemini-3.5-flash-lite")
    ),

    // Transactional Email (SMTP Gmail/Nodemailer or Resend HTTP API — optional)
    SMTP_HOST: z.preprocess(emptyToUndefined, z.string().optional()),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_SECURE: z.preprocess(
      (val) =>
        val === undefined || val === ""
          ? true
          : val === true || val === "true",
      z.boolean().default(true)
    ),
    SMTP_USER: z.preprocess(emptyToUndefined, z.string().optional()),
    SMTP_PASS: z.preprocess(emptyToUndefined, z.string().optional()),
    RESEND_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    EMAIL_FROM: z.preprocess(
      emptyToUndefined,
      z.string().default("HOSTELIA <onboarding@resend.dev>")
    ),

    // Enterprise Security, Encryption, OAuth & Verification (optional in dev/test)
    APP_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    GOOGLE_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().optional()),
    GOOGLE_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
    REQUIRE_EMAIL_VERIFICATION: z.preprocess(
      (val) => val === true || val === "true",
      z.boolean().default(false)
    ),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_SECRET"],
          message:
            "JWT_SECRET is required and must be at least 32 characters in production",
        });
      }
    }
  });

export type Env = Omit<z.infer<typeof envSchema>, "JWT_SECRET"> & {
  JWT_SECRET: string;
};

export function parseEnv(rawEnv: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.parse(rawEnv);
  return {
    ...parsed,
    JWT_SECRET: parsed.JWT_SECRET ?? DEV_FALLBACK_JWT_SECRET,
  };
}

export const env: Env = parseEnv();

export function getClientOrigins(clientUrl: string = env.CLIENT_URL): string[] {
  return clientUrl
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}
