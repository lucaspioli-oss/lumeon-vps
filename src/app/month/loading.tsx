import { DotSpinner } from "@/components/ui/dot-spinner";

export default function MonthLoading() {
  return (
    <div className="flex items-center justify-center min-h-[80vh]">
      <DotSpinner size="lg" />
    </div>
  );
}
