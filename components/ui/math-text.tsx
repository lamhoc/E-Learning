'use client';

import React, { useMemo } from 'react';
import katex from 'katex';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parseSegments } from '@/lib/math-utils';
import { splitPlainTextWithLinks } from '@/lib/chat-link-utils';

export type MathTextProps = {
  content?: string | null;
  text?: string | null;
  className?: string;
  as?: 'div' | 'span' | 'p';
};

// Bọc React.memo để tối ưu hiệu năng render KaTeX
export const MathText = React.memo(
  function MathText({
    content,
    text,
    className = '',
    as: Component = 'div',
  }: MathTextProps) {
    const rawContent = text ?? content ?? '';

    const segments = useMemo(() => {
      if (!rawContent) return [];
      return parseSegments(rawContent);
    }, [rawContent]);

    if (!rawContent) return null;

    return (
      <Component className={cn('max-w-full break-words text-left whitespace-pre-line', className)}>
        {segments.map((segment, index) => {
          if (segment.type === 'block-math') {
            try {
              const html = katex.renderToString(segment.value, {
                displayMode: true,
                throwOnError: false,
                strict: false,
              });
              return (
                <span
                  key={index}
                  className="my-2.5 block max-w-full overflow-x-auto overflow-y-hidden py-1.5 text-left"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              );
            } catch {
              return (
                <span key={index} className="text-destructive font-mono text-xs text-left block my-1">
                  $${segment.value}$$
                </span>
              );
            }
          }

          if (segment.type === 'inline-math') {
            try {
              const html = katex.renderToString(segment.value, {
                displayMode: false,
                throwOnError: false,
                strict: false,
              });
              return (
                <span
                  key={index}
                  className="inline-block align-middle px-0.5 leading-normal overflow-visible"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              );
            } catch {
              return (
                <span key={index} className="text-destructive font-mono text-xs">
                  ${segment.value}$
                </span>
              );
            }
          }

          // Plain text: giữ nguyên xuống dòng từng ý và tự động nhận diện liên kết an toàn
          const lines = segment.value.split('\n');
          return (
            <React.Fragment key={index}>
              {lines.map((line, lIdx) => {
                const linkParts = splitPlainTextWithLinks(line);
                return (
                  <React.Fragment key={lIdx}>
                    {lIdx > 0 && <br />}
                    {linkParts.map((part, pIdx) =>
                      part.type === 'link' ? (
                        <a
                          key={pIdx}
                          href={part.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-sky-400 underline underline-offset-2 hover:text-blue-500 dark:hover:text-sky-300 inline-flex max-w-full items-center gap-1 break-all font-medium transition-colors"
                        >
                          <span className="min-w-0 break-words">{part.label}</span>
                          <ExternalLink className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <React.Fragment key={pIdx}>{part.value}</React.Fragment>
                      ),
                    )}
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          );
        })}
      </Component>
    );
  },
  (prev, next) =>
    (prev.text ?? prev.content) === (next.text ?? next.content) &&
    prev.className === next.className &&
    prev.as === next.as
);
