// ==================== TRAINING MODULE TYPES ====================

export interface ExerciseCatalog {
  id: string;
  name: string;
  nameNormalized: string;
  muscleGroup: string;
  equipment: string;
  category: string;
  description?: string | null;
  tips?: string | null;
  isGlobal: boolean;
  createdByUserId?: string | null;
}

export interface WorkoutTemplateExercise {
  id: string;
  exerciseId: string;
  position: number;
  targetSets: number;
  targetReps: string;
  targetRestSec: number;
  notes?: string | null;
  supersetGroup?: string | null;
  substitutions?: string[] | null;
  exercise: ExerciseCatalog;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  label?: string | null;
  description?: string | null;
  color: string;
  position: number;
  isAiGenerated: boolean;
  isActive: boolean;
  exercises: WorkoutTemplateExercise[];
  _count?: { sessions: number };
  lastSessionDate?: string | null;
  lastSessionAt?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkoutSetLog {
  id: string;
  sessionId: string;
  workoutExerciseId?: string | null;
  exerciseName: string;
  exerciseId?: string | null;
  setNumber: number;
  reps?: number | null;
  weightKg?: number | null;
  durationSec?: number | null;
  isWarmup: boolean;
  isDropset: boolean;
  completedAt: Date;
}

export interface WorkoutSession {
  id: string;
  userId: string;
  templateId?: string | null;
  templateName?: string | null;
  date: string;
  startedAt: Date;
  finishedAt?: Date | null;
  durationSec?: number | null;
  notes?: string | null;
  status: "active" | "completed" | "abandoned";
  sets: WorkoutSetLog[];
  createdAt: Date;
}

export interface ExerciseHistory {
  date: string;
  sets: Array<{
    setNumber: number;
    reps: number | null;
    weightKg: number | null;
  }>;
}

export interface TrainingProgress {
  weeklyVolume: Array<{ weekStart: string; volume: number }>;
  thisWeekVolume: number;
  lastWeekVolume: number;
  prs: Array<{ exerciseName: string; maxWeightKg: number }>;
  exercises: Array<{ exerciseId: string; exerciseName: string }>;
  featured: {
    exerciseId: string;
    exerciseName: string;
    series: Array<{ date: string; maxWeight: number }>;
    pr: number;
  } | null;
}

export interface TrainingStats {
  totalSessions: number;
  totalSets: number;
  totalVolume: number; // kg total
  weekSessions: number;
  weekGoal: number;
  currentStreak: number; // consecutive weeks with 3+ sessions
  bestStreak: number;
  bestExercise: string | null;
  lastWorkoutDate: string | null;
}

// Onboarding types for AI plan generation
export type TrainingType = "musculacao" | "funcional" | "calistenia" | "esporte" | "casa";
export type TrainingSport = "boxe" | "muay_thai" | "jiu_jitsu" | "mma" | "futebol" | "basquete" | "natacao" | "tenis" | "outro";
export type TrainingGoal = "hipertrofia" | "forca" | "emagrecimento" | "resistencia" | "definicao" | "saude_geral" | "condicionamento" | "mobilidade" | "tonificacao" | "manutencao" | "progressoes" | "prevencao_lesao" | "performance";
export type TrainingLevel = "iniciante" | "intermediario" | "avancado";
export type TrainingEquipment = "academia_completa" | "home_gym" | "peso_corporal" | "minimalista";
export type TrainingEquipmentItem = "halteres" | "elasticos" | "barra_fixa" | "colchonete" | "banco" | "kettlebell" | "nenhum";
export type TrainingHistory = "nunca" | "menos_6m" | "6m_2a" | "mais_2a";

export interface TrainingOnboardingData {
  trainingType: TrainingType;
  goal: TrainingGoal;
  level: TrainingLevel;
  frequency: number; // 2-6
  equipment: TrainingEquipment;
  availableTime: number; // minutes
  sport?: TrainingSport;
  sportFocus?: string;
  sportCustom?: string;
  equipmentItems?: TrainingEquipmentItem[];
  trainingHistory?: TrainingHistory;
  age?: number;
  gender?: string;
  weightKg?: number;
  heightCm?: number;
  focusMuscles?: string[];
  limitations?: string;
}

export interface TrainingPlanJson {
  meta: {
    goalLabel: string;
    frequency: number;
    levelLabel: string;
    periodization: string;
    generatedAtISO: string;
    disclaimer: string;
  };
  templates: Array<{
    label: string;
    name: string;
    description: string;
    exercises: Array<{
      exerciseName: string;
      muscleGroup: string;
      sets: number;
      reps: string;
      restSec: number;
      tips: string;
      substitutions: string[];
    }>;
  }>;
  weeklySchedule: Array<{
    day: string;
    templateLabel: string | null;
  }>;
  guidelines: string[];
  progressionTips: string[];
}

// Muscle group labels in PT-BR
export const MUSCLE_GROUP_LABELS: Record<string, string> = {
  peito: "Peito",
  costas: "Costas",
  ombros: "Ombros",
  biceps: "Bíceps",
  triceps: "Tríceps",
  pernas: "Pernas",
  gluteos: "Glúteos",
  abdomen: "Abdômen",
  cardio: "Cardio",
  corpo_inteiro: "Corpo Inteiro",
};

export const EQUIPMENT_LABELS: Record<string, string> = {
  barra: "Barra",
  haltere: "Haltere",
  maquina: "Máquina",
  cabo: "Cabo",
  peso_corporal: "Peso Corporal",
  kettlebell: "Kettlebell",
  elastico: "Elástico",
  nenhum: "Nenhum",
};

export const TRAINING_GOAL_LABELS: Record<TrainingGoal, string> = {
  hipertrofia: "Hipertrofia",
  forca: "Força",
  emagrecimento: "Emagrecimento",
  resistencia: "Resistência",
  definicao: "Definição",
  saude_geral: "Saúde Geral",
  condicionamento: "Condicionamento",
  mobilidade: "Mobilidade",
  tonificacao: "Tonificação",
  manutencao: "Manutenção",
  progressoes: "Progressões",
  prevencao_lesao: "Prevenção de Lesão",
  performance: "Performance",
};

export const TRAINING_TYPE_LABELS: Record<TrainingType, string> = {
  musculacao: "Musculação",
  funcional: "Funcional",
  calistenia: "Calistenia",
  esporte: "Esporte",
  casa: "Treino em Casa",
};

export const TRAINING_SPORT_LABELS: Record<TrainingSport, string> = {
  boxe: "Boxe",
  muay_thai: "Muay Thai",
  jiu_jitsu: "Jiu-Jitsu",
  mma: "MMA",
  futebol: "Futebol",
  basquete: "Basquete",
  natacao: "Natação",
  tenis: "Tênis",
  outro: "Outro",
};

export const TRAINING_EQUIPMENT_ITEM_LABELS: Record<TrainingEquipmentItem, string> = {
  halteres: "Halteres",
  elasticos: "Elásticos",
  barra_fixa: "Barra Fixa",
  colchonete: "Colchonete",
  banco: "Banco",
  kettlebell: "Kettlebell",
  nenhum: "Só meu corpo",
};

export const TRAINING_LEVEL_LABELS: Record<TrainingLevel, string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  avancado: "Avançado",
};

export const TRAINING_EQUIPMENT_LABELS: Record<TrainingEquipment, string> = {
  academia_completa: "Academia Completa",
  home_gym: "Home Gym",
  peso_corporal: "Peso Corporal",
  minimalista: "Minimalista",
};

// ==================== CARDIO ====================

export interface CardioSession {
  id: string;
  userId: string;
  source: "manual" | "strava";
  stravaActivityId?: string | null;
  activityType: "run" | "walk" | "bike" | "swim" | "hike";
  date: string;
  startedAt: string;
  finishedAt?: string | null;
  durationSec?: number | null;
  distanceMeters?: number | null;
  avgPaceSec?: number | null;
  bestPaceSec?: number | null;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  elevationGain?: number | null;
  caloriesBurned?: number | null;
  encodedPolyline?: string | null;
  notes?: string | null;
  title?: string | null;
  status: "active" | "completed" | "abandoned";
  createdAt: string;
}

export interface CardioStats {
  totalSessions: number;
  totalDistanceM: number;
  weekDistanceM: number;
  weekSessions: number;
  avgPaceSec: number | null;
  bestPaceSec: number | null;
  totalDurationSec: number;
  lastRunDate: string | null;
}

export interface StravaStatus {
  connected: boolean;
  athleteName?: string;
  profileImageUrl?: string;
  lastSyncAt?: string;
  /**
   * A integração nativa do Strava foi retirada (eles passaram a cobrar pela criação
   * do app) e as credenciais não existem mais no ambiente. Sem isso, o card viraria
   * um botão que leva a uma URL de autorização sem client_id.
   */
  configured?: boolean;
}

/** Contrato das marcas de wearable — mesmo shape do Strava, campo ausente vem null. */
export interface WearableStatus {
  connected: boolean;
  athleteName: string | null;
  profileImageUrl: string | null;
  lastSyncAt: string | null;
  /** Credencial da marca presente no ambiente; sem ela o card não é exibido. */
  configured?: boolean;
}

// ==================== TERRITORY ====================

export interface TerritoryStats {
  totalHexes: number;
  totalDistanceM: number;
  totalRunCount: number;
  hexesStolen: number;
  hexesLost: number;
  rank: number;
  friendCount: number;
}

export interface TerritoryLeaderboardEntry {
  rank: number;
  userId: string;
  username: string | null;
  name: string | null;
  image: string | null;
  hexCount: number;
  isCurrentUser: boolean;
}

export interface HexDisplayData {
  h3Index: string;
  ownerId: string;
  ownerName?: string;
  capturedAt: string;
  boundary: [number, number][];
  isCurrentUser: boolean;
  isFriend: boolean;
}

// ==================== SUB-TABS ====================

export type TrainingSubTab = "musculacao" | "cardio";

// ==================== PLAN SCHEDULE ====================

export interface PlanScheduleDay {
  day: string;
  templateLabel: string | null;
}

// ==================== PERSONAL RECORDS ====================

export interface ExercisePR {
  exerciseId: string;
  maxWeightKg: number;
}

export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  run: "Corrida",
  walk: "Caminhada",
  bike: "Ciclismo",
  swim: "Natação",
  hike: "Trilha",
};
