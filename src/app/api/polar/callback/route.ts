import { makeCallbackHandler } from "@/server/wearables/handlers";

// Volta para uma página web (não deep link): o app detecta o retorno no resume.
export const GET = makeCallbackHandler("polar");
