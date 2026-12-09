'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';

export function PasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (password.length < 12) {
      setErrorMessage('Mật khẩu cần có ít nhất 12 ký tự.');
      return;
    }
    if (password !== confirmation) {
      setErrorMessage('Hai mật khẩu chưa khớp.');
      return;
    }

    setPending(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        role?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error || 'Không thể lưu mật khẩu mới.');
        setPending(false);
        return;
      }

      router.replace(
        data.role === 'teacher'
          ? '/teacher/dashboard'
          : data.role === 'admin'
            ? '/admin'
            : data.role === 'student'
              ? '/student/dashboard'
              : '/subjects',
      );
      router.refresh();
    } catch {
      setErrorMessage('Không thể kết nối máy chủ.');
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="new-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
          Mật khẩu mới
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          placeholder="Ít nhất 12 ký tự"
        />
      </div>
      <div>
        <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
          Nhập lại mật khẩu
        </label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          placeholder="Nhập lại mật khẩu mới"
        />
      </div>

      {errorMessage && (
        <p role="alert" className="rounded-lg border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-sm text-red-800 dark:text-red-200">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? 'Đang lưu...' : 'Lưu mật khẩu và mở dashboard'}
      </button>
    </form>
  );
}
