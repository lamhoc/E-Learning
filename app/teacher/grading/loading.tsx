import { Skeleton } from '@/components/ui/skeleton';

export default function TeacherGradingLoading() {
  return (
    <div className="min-w-0">
      <header className="hidden lg:block sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-5 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between">
          <Skeleton className="h-4 w-36 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="size-9 rounded-full bg-slate-200 dark:bg-slate-800" />
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
        {/* Header */}
        <div className="space-y-2">
          <Skeleton className="h-8 w-60 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="h-4 w-96 rounded-md bg-slate-200 dark:bg-slate-800" />
        </div>

        {/* Metric Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          <Skeleton className="h-20 rounded-2xl bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800" />
          <Skeleton className="h-20 rounded-2xl bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800" />
        </div>

        {/* Table Skeleton */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-9 w-64 rounded-xl bg-slate-100 dark:bg-slate-800" />
            <Skeleton className="h-9 w-32 rounded-xl bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="space-y-3 pt-2">
            <Skeleton className="h-16 w-full rounded-xl bg-slate-50 dark:bg-slate-800/70" />
            <Skeleton className="h-16 w-full rounded-xl bg-slate-50 dark:bg-slate-800/70" />
            <Skeleton className="h-16 w-full rounded-xl bg-slate-50 dark:bg-slate-800/70" />
            <Skeleton className="h-16 w-full rounded-xl bg-slate-50 dark:bg-slate-800/70" />
          </div>
        </div>
      </div>
    </div>
  );
}

