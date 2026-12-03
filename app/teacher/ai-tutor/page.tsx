'use client';

import { AiTutorWorkspace, type TutorSuggestion } from '@/components/chat/ai-tutor-workspace';

const TEACHER_SUGGESTIONS: TutorSuggestion[] = [
  {
    icon: '🎬',
    title: 'Kịch bản bài giảng',
    prompt: 'Soạn kịch bản video bài giảng 3 phút về ứng dụng AI trong giáo dục',
  },
  {
    icon: '📋',
    title: 'Rubric chấm điểm',
    prompt: 'Xây dựng thang điểm Rubric đánh giá đồ án môn Lập trình Web theo thang điểm 10',
  },
  {
    icon: '🧪',
    title: 'Ngân hàng câu hỏi',
    prompt: 'Tạo 5 câu hỏi trắc nghiệm kèm giải thích chi tiết về Cấu trúc dữ liệu & Giải thuật',
  },
  {
    icon: '📖',
    title: 'Đề cương môn học',
    prompt: 'Soạn đề cương chi tiết môn học 15 buổi chuẩn đào tạo tín chỉ',
  },
];

export default function TeacherAiTutorPage() {
  return (
    <AiTutorWorkspace
      role="teacher"
      subtitle="Trợ lý học thuật & khảo thí toàn năng 24/7"
      defaultDisplayName="Giảng viên"
      greetingPrefix="Xin chào Thầy/Cô"
      greetingDescription="Hỗ trợ soạn giáo án, kịch bản bài giảng, tạo rubric chấm điểm thang 10, ra đề thi hoặc gửi/dán ảnh bài làm, đề bài để AI phân tích nhanh."
      placeholder="Hỏi bất kỳ điều gì hoặc gửi/dán ảnh bài làm, đề thi để AI phân tích..."
      suggestions={TEACHER_SUGGESTIONS}
    />
  );
}
