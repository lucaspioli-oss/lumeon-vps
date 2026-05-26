import { ModuleGuard } from "@/components/modules/module-guard";

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGuard moduleId="ferramentas">{children}</ModuleGuard>;
}
