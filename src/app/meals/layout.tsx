import { ModuleGuard } from "@/components/modules/module-guard";

export default function MealsLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="refeicao">{children}</ModuleGuard>;
}
