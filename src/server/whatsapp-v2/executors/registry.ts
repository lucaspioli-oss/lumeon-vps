/**
 * Registry final de executores (base + correct_last).
 */

import type { Executor } from "../types";
import { BASE_EXECUTORS } from "./base";
import { correct_last } from "./correct";

export const EXECUTORS: Record<string, Executor> = {
  ...BASE_EXECUTORS,
  correct_last,
};

export function getExecutor(name: string): Executor | null {
  return EXECUTORS[name] ?? null;
}
