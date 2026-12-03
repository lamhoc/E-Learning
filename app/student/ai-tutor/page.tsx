'use client';

import { AiTutorWorkspace, type TutorSuggestion } from '@/components/chat/ai-tutor-workspace';

const STUDENT_SUGGESTIONS: TutorSuggestion[] = [
  {
    icon: '📝',
    title: 'Kịch bản thuyết trình',
    prompt: 'Viết cho mình kịch bản thuyết trình 3 phút về biến đổi khí hậu',
  },
  {
    icon: '💻',
    title: 'Lập trình Python',
    prompt: 'Viết code Python tìm số nguyên tố và giải thích từng dòng',
  },
  {
    icon: '⚡',
    title: 'Giải bài tập Toán học',
    prompt: 'Giải chi tiết phương trình bậc hai $2x^2 - 5x + 2 = 0$ từng bước',
  },
  {
    icon: '📅',
    title: 'Kế hoạch học tập',
    prompt: 'Lập kế hoạch ôn thi trong 7 ngày hiệu quả cho sinh viên',
  },
];

export default function StudentAiTutorPage() {
  return (
    <AiTutorWorkspace
      role="student"
      subtitle="Trợ lý học tập & giải đáp toàn năng 24/7"
      defaultDisplayName="Sinh viên"
      greetingPrefix="Xin chào"
      greetingDescription="Hỏi bất cứ điều gì hoặc chụp/dán ảnh bài làm viết tay, đề bài Toán/Lập trình — AI sẽ đọc ảnh và giải thích chi tiết từng bước."
      placeholder="Hỏi bất kỳ điều gì hoặc gửi/dán ảnh bài làm để AI phân tích..."
      suggestions={STUDENT_SUGGESTIONS}
    />
  );
}
