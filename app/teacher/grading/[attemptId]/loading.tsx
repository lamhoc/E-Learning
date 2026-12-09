import { Skeleton } from '@/components/ui/skeleton';

export default function EssayGradingDetailLoading() {
  return (
    <div className="min-w-0">
      <header className="hidden lg:block sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-5 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between">
          <Skeleton className="h-4 w-36 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="size-9 rounded-full bg-slate-200 dark:bg-slate-800" />
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
        {/* Breadcrumb & Status */}
        <div className="flex items-center justify-between">
          <Skeleton className="h-7 w-52 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="h-7 w-28 rounded-full bg-slate-200 dark:bg-slate-800" />
        </div>

        {/* Student Profile Card */}
        <Skeleton className="h-28 w-full rounded-2xl bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800" />

        {/* Question Split View Cards */}
        <div className="space-y-6">
          <Skeleton className="h-96 w-full rounded-2xl bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800" />
          <Skeleton className="h-96 w-full rounded-2xl bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800" />
        </div>
      </div>
    </div>
  );
}

