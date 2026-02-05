import { LEVELS, XP_PER_LEVEL_AFTER_10 } from "./constants";

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  xpForCurrentLevel: number;
  xpForNextLevel: number;
  xpProgress: number;
  xpNeeded: number;
  progressPercentage: number;
}

function romanNumeral(num: number): string {
  const romanNumerals: [number, string][] = [
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let result = "";
  let remaining = num;
  for (const [value, numeral] of romanNumerals) {
    while (remaining >= value) {
      result += numeral;
      remaining -= value;
    }
  }
  return result;
}

export function calculateLevel(totalXp: number): { level: number; title: string } {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (totalXp >= LEVELS[i].xpRequired) {
      if (i === LEVELS.length - 1) {
        const xpAfterLevel10 = totalXp - LEVELS[i].xpRequired;
        const extraLevels = Math.floor(xpAfterLevel10 / XP_PER_LEVEL_AFTER_10);
        const level = 10 + extraLevels;
        const title = extraLevels > 0 ? "Lenda " + romanNumeral(extraLevels + 1) : "Lenda";
        return { level, title };
      }
      return { level: LEVELS[i].level, title: LEVELS[i].title };
    }
  }
  return { level: 1, title: "Iniciante" };
}

export function getLevelInfo(totalXp: number): LevelInfo {
  const { level, title } = calculateLevel(totalXp);
  let xpForCurrentLevel: number;
  let xpForNextLevel: number;
  
  if (level <= 10) {
    xpForCurrentLevel = LEVELS[level - 1].xpRequired;
    xpForNextLevel = level < 10 ? LEVELS[level].xpRequired : LEVELS[9].xpRequired + XP_PER_LEVEL_AFTER_10;
  } else {
    const levelsAbove10 = level - 10;
    xpForCurrentLevel = LEVELS[9].xpRequired + (levelsAbove10 * XP_PER_LEVEL_AFTER_10);
    xpForNextLevel = xpForCurrentLevel + XP_PER_LEVEL_AFTER_10;
  }
  
  const xpProgress = totalXp - xpForCurrentLevel;
  const xpNeeded = xpForNextLevel - xpForCurrentLevel;
  const progressPercentage = Math.min((xpProgress / xpNeeded) * 100, 100);
  
  return { level, title, currentXp: totalXp, xpForCurrentLevel, xpForNextLevel, xpProgress, xpNeeded, progressPercentage };
}

export function checkLevelUp(previousXp: number, newXp: number): { leveledUp: boolean; newLevel: number; newTitle: string } {
  const previousLevel = calculateLevel(previousXp);
  const newLevel = calculateLevel(newXp);
  return { leveledUp: newLevel.level > previousLevel.level, newLevel: newLevel.level, newTitle: newLevel.title };
}

export function formatXp(xp: number): string {
  if (xp >= 1000) {
    return (xp / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  }
  return xp.toString();
}
