/**
 * Mapa de executores BASE (sem correct_last, para evitar import circular).
 * correct.ts importa daqui; registry.ts junta tudo.
 */

import type { Executor } from "../types";
import { log_meal, manage_meal, log_water } from "./nutrition";
import { manage_habit, manage_day } from "./habits";
import { manage_task } from "./tasks";
import { manage_event, manage_reminder } from "./planner";
import { record_transaction } from "./finance";
import { query, navigate, chat } from "./misc";

export const BASE_EXECUTORS: Record<string, Executor> = {
  log_meal,
  manage_meal,
  log_water,
  manage_habit,
  manage_day,
  manage_task,
  manage_event,
  manage_reminder,
  record_transaction,
  query,
  navigate,
  chat,
};
