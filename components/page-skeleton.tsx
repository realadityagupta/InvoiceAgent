import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-full max-w-64" />
      <Skeleton className="h-4 w-full max-w-96" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
