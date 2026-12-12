import { PosterSkeletonRow, Skeleton } from "./States";

export function GridPageSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className="container-page py-10" aria-busy="true" aria-label={label}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-9 w-72 max-w-full" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      <div className="mt-10 space-y-10"><PosterSkeletonRow /><PosterSkeletonRow /></div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading movie">
      <Skeleton className="h-72 w-full rounded-none sm:h-96" />
      <div className="container-page -mt-24 flex gap-6">
        <Skeleton className="aspect-[2/3] w-32 shrink-0 sm:w-48" />
        <div className="flex-1 space-y-3 pt-28">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}

export function PanelSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}
    </div>
  );
}
