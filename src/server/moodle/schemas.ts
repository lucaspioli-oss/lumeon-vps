/**
 * Schemas zod dos bodies dos endpoints Moodle. Módulo `@/`-free (só depende de
 * `zod`, resolvido em node_modules) para ser testável via `tsx --test`.
 */

import { z } from "zod";

export const discoverSchema = z.object({
  siteUrl: z.string().url(),
});

export const createConnectionSchema = z.object({
  siteUrl: z.string().url(),
  encodedToken: z.string().min(10),
  // passport é OBRIGATÓRIO (gerado pelo app no início do launch). Sem ele não dá
  // para recomputar o siteid do MD5 → validação impossível.
  passport: z.string().min(1),
});

/**
 * Body do POST /api/moodle/connections/by-token — fluxo fallback de token manual.
 * Usado em Moodles com `forcedurlscheme` no admin, onde o SSO Launch redireciona
 * para o app nativo do Moodle e o callback nunca chega ao Lumeon. O usuário gera
 * o wstoken manualmente em `/admin/tool/mobile/getsitetoken.php` e o cola aqui.
 *
 * Sem passport: não há siteid para validar — confiamos em `getSiteInfo(token)`
 * para provar que o token é legítimo (só o Moodle real aceita esse token).
 */
export const createConnectionByTokenSchema = z.object({
  siteUrl: z.string().url(),
  token: z.string().min(10),
});

export const importCourseSchema = z.object({
  planId: z.string().cuid(),
});

/**
 * Body do POST /api/moodle/connections/[id]/bootstrap — setup de um clique.
 * O app já montou a lista (syncNow + listCourses), pré-marcou as "cursando agora"
 * client-side (isCurrentCourse) e o aluno ajustou; aqui chegam só os IDs escolhidos.
 * O bootstrap NÃO re-sincroniza nem decide heurística — apenas cria/reusa o plano e
 * importa os cursos recebidos. Lista vazia é permitida (cria só o plano vazio).
 */
export const bootstrapSchema = z.object({
  moodleCourseIds: z.array(z.number().int()).max(100),
});
