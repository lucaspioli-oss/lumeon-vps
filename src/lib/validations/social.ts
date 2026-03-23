import { z } from "zod";

export const RESERVED_USERNAMES = [
  "admin", "api", "settings", "profile", "login", "cadastro",
  "welcome", "add", "u", "finance", "meals", "tools", "analytics",
  "agenda", "month", "onboarding", "manutencao", "help", "support",
  "lumeon", "system", "mod", "moderator", "staff",
] as const;

export const usernameSchema = z
  .string()
  .min(3, "Username deve ter pelo menos 3 caracteres")
  .max(20, "Username deve ter no máximo 20 caracteres")
  .regex(
    /^[a-z0-9_]+$/,
    "Apenas letras minúsculas, números e underscores"
  )
  .refine(
    (val) => !RESERVED_USERNAMES.includes(val as typeof RESERVED_USERNAMES[number]),
    "Este username é reservado"
  );

export function isUsernameReserved(username: string): boolean {
  return RESERVED_USERNAMES.includes(username.toLowerCase() as typeof RESERVED_USERNAMES[number]);
}
