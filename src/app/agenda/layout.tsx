import { ModuleGuard } from "@/components/modules/module-guard";

export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="agenda">{children}</ModuleGuard>;
}
