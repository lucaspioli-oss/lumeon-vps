import { ModuleGuard } from "@/components/modules/module-guard";

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="financeiro">{children}</ModuleGuard>;
}
