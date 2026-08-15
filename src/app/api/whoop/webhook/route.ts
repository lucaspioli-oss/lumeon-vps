import { handleWhoopWebhook } from "@/server/wearables/webhooks";

// Rota pública: a assinatura é validada dentro do handler antes de qualquer escrita.
export const POST = handleWhoopWebhook;
