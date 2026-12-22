import { Download } from "lucide-react";
import { cn } from "@/lib/utils";

export function ClinicAppDownload({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <a
      href="/api/clinic-app-download"
      className={cn(
        compact
          ? "inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#E8F2EA] px-3 py-1.5 text-xs font-bold text-brand"
          : "flex items-center gap-2 rounded-2xl bg-[#E8F2EA] px-3 py-2.5 text-sm font-bold text-brand transition hover:bg-[#dceadf]",
        className
      )}
    >
      <Download className="size-4" />
      دانلود اپ کلینیک
    </a>
  );
}
