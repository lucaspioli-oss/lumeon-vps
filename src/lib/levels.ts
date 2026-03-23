import { LEVELS, XP_PER_LEVEL_AFTER_MAX } from "./constants";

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
  const maxLevel = LEVELS[LEVELS.length - 1];
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (totalXp >= LEVELS[i].xpRequired) {
      if (i === LEVELS.length - 1) {
        const xpAfterMax = totalXp - maxLevel.xpRequired;
        const extraLevels = Math.floor(xpAfterMax / XP_PER_LEVEL_AFTER_MAX);
        const level = maxLevel.level + extraLevels;
        const title = extraLevels > 0 ? maxLevel.title + " " + romanNumeral(extraLevels + 1) : maxLevel.title;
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
  
  const maxDefinedLevel = LEVELS[LEVELS.length - 1].level;
  if (level <= maxDefinedLevel) {
    xpForCurrentLevel = LEVELS[level - 1].xpRequired;
    xpForNextLevel = level < maxDefinedLevel ? LEVELS[level].xpRequired : LEVELS[LEVELS.length - 1].xpRequired + XP_PER_LEVEL_AFTER_MAX;
  } else {
    const levelsAboveMax = level - maxDefinedLevel;
    xpForCurrentLevel = LEVELS[LEVELS.length - 1].xpRequired + (levelsAboveMax * XP_PER_LEVEL_AFTER_MAX);
    xpForNextLevel = xpForCurrentLevel + XP_PER_LEVEL_AFTER_MAX;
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
