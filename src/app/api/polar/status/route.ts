import { makeStatusHandler } from "@/server/wearables/handlers";

// Mesmo shape de /api/strava/status — o card do app é cópia quase 1:1.
export const GET = makeStatusHandler("polar");
