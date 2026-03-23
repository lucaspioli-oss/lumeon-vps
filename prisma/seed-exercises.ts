import { PrismaClient } from "@prisma/client";

function normalize(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

interface ExerciseSeed {
  name: string;
  muscleGroup: string;
  equipment: string;
  category: string;
}

const exercises: ExerciseSeed[] = [
  // ===================== PEITO (10) =====================
  { name: "Supino Reto com Barra", muscleGroup: "peito", equipment: "barra", category: "musculacao" },
  { name: "Supino Inclinado com Halteres", muscleGroup: "peito", equipment: "haltere", category: "musculacao" },
  { name: "Supino Declinado com Barra", muscleGroup: "peito", equipment: "barra", category: "musculacao" },
  { name: "Crucifixo com Halteres", muscleGroup: "peito", equipment: "haltere", category: "musculacao" },
  { name: "Peck Deck", muscleGroup: "peito", equipment: "maquina", category: "musculacao" },
  { name: "Cross Over", muscleGroup: "peito", equipment: "cabo", category: "musculacao" },
  { name: "Flexão de Braço", muscleGroup: "peito", equipment: "peso_corporal", category: "musculacao" },
  { name: "Supino Reto com Halteres", muscleGroup: "peito", equipment: "haltere", category: "musculacao" },
  { name: "Crucifixo Inclinado", muscleGroup: "peito", equipment: "haltere", category: "musculacao" },
  { name: "Pullover", muscleGroup: "peito", equipment: "haltere", category: "musculacao" },

  // ===================== COSTAS (10) =====================
  { name: "Puxada Frontal", muscleGroup: "costas", equipment: "maquina", category: "musculacao" },
  { name: "Remada Curvada com Barra", muscleGroup: "costas", equipment: "barra", category: "musculacao" },
  { name: "Remada Sentada", muscleGroup: "costas", equipment: "cabo", category: "musculacao" },
  { name: "Remada Unilateral com Haltere", muscleGroup: "costas", equipment: "haltere", category: "musculacao" },
  { name: "Barra Fixa", muscleGroup: "costas", equipment: "peso_corporal", category: "musculacao" },
  { name: "Pulldown", muscleGroup: "costas", equipment: "cabo", category: "musculacao" },
  { name: "Puxada Aberta", muscleGroup: "costas", equipment: "maquina", category: "musculacao" },
  { name: "Remada Cavaleiro", muscleGroup: "costas", equipment: "maquina", category: "musculacao" },
  { name: "Serrátil na Polia", muscleGroup: "costas", equipment: "cabo", category: "musculacao" },
  { name: "Good Morning", muscleGroup: "costas", equipment: "barra", category: "musculacao" },

  // ===================== OMBROS (8) =====================
  { name: "Desenvolvimento com Halteres", muscleGroup: "ombros", equipment: "haltere", category: "musculacao" },
  { name: "Desenvolvimento Militar", muscleGroup: "ombros", equipment: "barra", category: "musculacao" },
  { name: "Elevação Lateral", muscleGroup: "ombros", equipment: "haltere", category: "musculacao" },
  { name: "Elevação Frontal", muscleGroup: "ombros", equipment: "haltere", category: "musculacao" },
  { name: "Face Pull", muscleGroup: "ombros", equipment: "cabo", category: "musculacao" },
  { name: "Crucifixo Invertido", muscleGroup: "ombros", equipment: "maquina", category: "musculacao" },
  { name: "Arnold Press", muscleGroup: "ombros", equipment: "haltere", category: "musculacao" },
  { name: "Encolhimento com Halteres", muscleGroup: "ombros", equipment: "haltere", category: "musculacao" },

  // ===================== BICEPS (7) =====================
  { name: "Rosca Direta com Barra", muscleGroup: "biceps", equipment: "barra", category: "musculacao" },
  { name: "Rosca Alternada", muscleGroup: "biceps", equipment: "haltere", category: "musculacao" },
  { name: "Rosca Martelo", muscleGroup: "biceps", equipment: "haltere", category: "musculacao" },
  { name: "Rosca Scott", muscleGroup: "biceps", equipment: "maquina", category: "musculacao" },
  { name: "Rosca Concentrada", muscleGroup: "biceps", equipment: "haltere", category: "musculacao" },
  { name: "Rosca na Polia", muscleGroup: "biceps", equipment: "cabo", category: "musculacao" },
  { name: "Rosca 21", muscleGroup: "biceps", equipment: "barra", category: "musculacao" },

  // ===================== TRICEPS (7) =====================
  { name: "Tríceps Pulley", muscleGroup: "triceps", equipment: "cabo", category: "musculacao" },
  { name: "Tríceps Testa", muscleGroup: "triceps", equipment: "barra", category: "musculacao" },
  { name: "Mergulho", muscleGroup: "triceps", equipment: "peso_corporal", category: "musculacao" },
  { name: "Tríceps Francês", muscleGroup: "triceps", equipment: "haltere", category: "musculacao" },
  { name: "Tríceps Corda", muscleGroup: "triceps", equipment: "cabo", category: "musculacao" },
  { name: "Tríceps Coice", muscleGroup: "triceps", equipment: "haltere", category: "musculacao" },
  { name: "Supino Fechado", muscleGroup: "triceps", equipment: "barra", category: "musculacao" },

  // ===================== PERNAS (12) =====================
  { name: "Agachamento Livre", muscleGroup: "pernas", equipment: "barra", category: "musculacao" },
  { name: "Leg Press 45", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Cadeira Extensora", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Mesa Flexora", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Stiff", muscleGroup: "pernas", equipment: "barra", category: "musculacao" },
  { name: "Avanço", muscleGroup: "pernas", equipment: "haltere", category: "musculacao" },
  { name: "Hack Squat", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Agachamento Búlgaro", muscleGroup: "pernas", equipment: "haltere", category: "musculacao" },
  { name: "Panturrilha em Pé", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Panturrilha Sentado", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Cadeira Abdutora", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },
  { name: "Cadeira Adutora", muscleGroup: "pernas", equipment: "maquina", category: "musculacao" },

  // ===================== GLUTEOS (5) =====================
  { name: "Hip Thrust", muscleGroup: "gluteos", equipment: "barra", category: "musculacao" },
  { name: "Elevação Pélvica", muscleGroup: "gluteos", equipment: "peso_corporal", category: "musculacao" },
  { name: "Abdução de Quadril", muscleGroup: "gluteos", equipment: "maquina", category: "musculacao" },
  { name: "Passada com Halteres", muscleGroup: "gluteos", equipment: "haltere", category: "musculacao" },
  { name: "Glúteo na Polia", muscleGroup: "gluteos", equipment: "cabo", category: "musculacao" },

  // ===================== ABDOMEN (7) =====================
  { name: "Abdominal Crunch", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },
  { name: "Prancha", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },
  { name: "Elevação de Pernas", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },
  { name: "Russian Twist", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },
  { name: "Crunch na Polia", muscleGroup: "abdomen", equipment: "cabo", category: "musculacao" },
  { name: "Abdominal Infra", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },
  { name: "Prancha Lateral", muscleGroup: "abdomen", equipment: "peso_corporal", category: "musculacao" },

  // ===================== CARDIO (7) =====================
  { name: "Esteira", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },
  { name: "Bicicleta Ergométrica", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },
  { name: "Elíptico", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },
  { name: "Pular Corda", muscleGroup: "cardio", equipment: "nenhum", category: "cardio" },
  { name: "Remo Ergométrico", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },
  { name: "Escada", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },
  { name: "Transport", muscleGroup: "cardio", equipment: "maquina", category: "cardio" },

  // ===================== CORPO INTEIRO (5) =====================
  { name: "Burpee", muscleGroup: "corpo_inteiro", equipment: "peso_corporal", category: "funcional" },
  { name: "Kettlebell Swing", muscleGroup: "corpo_inteiro", equipment: "kettlebell", category: "funcional" },
  { name: "Clean and Press", muscleGroup: "corpo_inteiro", equipment: "barra", category: "funcional" },
  { name: "Thruster", muscleGroup: "corpo_inteiro", equipment: "barra", category: "funcional" },
  { name: "Turkish Get Up", muscleGroup: "corpo_inteiro", equipment: "kettlebell", category: "funcional" },
];

async function main() {
  const prisma = new PrismaClient();

  try {
    const data = exercises.map((ex) => ({
      name: ex.name,
      nameNormalized: normalize(ex.name),
      muscleGroup: ex.muscleGroup,
      equipment: ex.equipment,
      category: ex.category,
      isGlobal: true,
    }));

    const result = await prisma.exercise.createMany({
      data,
      skipDuplicates: true,
    });

    console.log(`Seeded ${result.count} exercises`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(console.error);
