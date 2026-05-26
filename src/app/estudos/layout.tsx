import { ModuleGuard } from "@/components/modules/module-guard";

export default function EstudosLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="estudos">{children}</ModuleGuard>;
}
