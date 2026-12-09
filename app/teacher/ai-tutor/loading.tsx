import { Skeleton } from '@/components/ui/skeleton';

export default function TeacherAiTutorLoading() {
  return (
    <div className="min-w-0">
      {/* Sidebar skeleton placeholder */}
      

      <div className="flex h-[calc(100dvh-56px)] lg:h-screen flex-col overflow-hidden min-w-0">
        {/* Topbar skeleton */}
        <header className="sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-4 py-3 backdrop-blur sm:px-8 lg:px-10 shrink-0">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-6 w-32 rounded-lg" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
        </header>

        {/* Chat area skeleton */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#f8faf8] dark:bg-[#09111E]">
          <div className="flex-1 px-4 py-6 sm:px-6 space-y-5 max-w-3xl mx-auto w-full">
            <div className="flex gap-3">
              <Skeleton className="size-8 rounded-full shrink-0" />
              <Skeleton className="h-24 w-3/4 rounded-2xl" />
            </div>
            <div className="flex gap-3 flex-row-reverse">
              <Skeleton className="size-8 rounded-full shrink-0" />
              <Skeleton className="h-16 w-1/2 rounded-2xl" />
            </div>
            <div className="flex gap-3">
              <Skeleton className="size-8 rounded-full shrink-0" />
              <Skeleton className="h-32 w-2/3 rounded-2xl" />
            </div>
          </div>

          <footer className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] px-4 py-4 sm:px-6">
            <div className="mx-auto max-w-3xl">
              <Skeleton className="h-14 w-full rounded-2xl" />
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

