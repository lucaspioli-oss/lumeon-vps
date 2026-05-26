import { ModuleGuard } from "@/components/modules/module-guard";

export default function TrainingLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="treino">{children}</ModuleGuard>;
}
