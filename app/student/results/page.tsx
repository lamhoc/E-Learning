import { AlertTriangle, Trophy } from 'lucide-react';
import { requireRole } from '@/lib/auth-cache';
import { getStudentResultsSummary } from '@/lib/student-results';
import { StudentResultsClient } from '@/components/student/student-results-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Kết quả học tập | Cổng Sinh viên LHU',
  description: 'Bảng điểm và theo dõi tiến độ thi, bài tập cá nhân tại Đại học Lạc Hồng.',
};

export default async function StudentResultsPage() {
  const { user } = await requireRole('student');
  const summary = await getStudentResultsSummary(user.id);

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-clip bg-slate-50 dark:bg-[#070D18]">
      <main className="w-full max-w-full min-w-0 p-4 sm:p-6 md:p-8 lg:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5 sm:pb-6 mb-6 sm:mb-8">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="grid size-11 sm:size-12 shrink-0 place-items-center rounded-2xl bg-amber-600/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400">
              <Trophy className="size-5.5 sm:size-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white break-words">
                Kết quả Học tập & Bảng điểm
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Theo dõi tiến độ, lịch sử làm bài thi, điểm chính thức và bài tập đã nộp
              </p>
            </div>
          </div>
        </div>

        {summary.hasError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Không thể tải đầy đủ dữ liệu kết quả học tập</p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                {summary.errorMessage || 'Vui lòng kiểm tra kết nối máy chủ CSDL và tải lại trang.'}
              </p>
            </div>
          </div>
        )}

        <StudentResultsClient
          examResults={summary.examAttempts}
          examSummaries={summary.examSummaries}
          assignmentResults={summary.assignmentSubmissions}
          stats={summary.stats}
        />
      </main>
    </div>
  );
}
