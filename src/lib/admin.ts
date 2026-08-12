const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

// Perfis de TESTE que devem refazer o onboarding (wizard /bem-vindo) a cada
// login. Para esses emails, /api/onboarding/preferences nunca marca
// onboardingCompleted=true, então o flag fica sempre false no DB/JWT e o
// roteamento de login sempre os manda pro wizard. Lista em ALWAYS_WIZARD_EMAILS
// (comma-separated). Mantém o email fora do código versionado (PII no mirror).
//
// Esta MESMA lista alimenta session.user.wizardReplay (ver lib/auth.ts): o app
// usa esse booleano pra zerar também as marcas locais dos wizards de feature
// (Modo Foco etc.). Não criar uma segunda env pra isso — fonte única aqui.
const ALWAYS_WIZARD_EMAILS = (process.env.ALWAYS_WIZARD_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isAlwaysWizard(email: string | null | undefined): boolean {
  if (!email) return false;
  return ALWAYS_WIZARD_EMAILS.includes(email.toLowerCase());
}
