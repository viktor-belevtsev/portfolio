import 'server-only';
import { Fragment, isValidElement, type ReactNode, type CSSProperties } from 'react';
import { getTranslations } from 'next-intl/server';
import { highlight } from '@/lib/content/highlight';
import { CopyCode } from './copy-code';

export async function CodeBlock({ children }: { children?: ReactNode }) {
  if (
    !isValidElement<{ className?: string; children: string }>(children) ||
    typeof children.props.children !== 'string'
  )
    return <pre>{children}</pre>;
  const [language, file] = children.props.className?.replace(/^language-/, '').split(':') ?? [];
  const { label, tokens } = await highlight(children.props.children, language);
  const t = await getTranslations('Reader');
  return (
    <div className="snippet">
      <div className="snippet-bar">
        <span>
          {file && file + ' · '}
          {label}
        </span>
        <CopyCode labels={{ copy: t('copy'), copied: t('copied'), error: t('error') }} />
      </div>
      <div className="code-scroll" role="region" tabIndex={0} aria-label={file || label}>
        <pre>
          <code>
            {tokens.map((line, i) => (
              <Fragment key={i}>
                {i > 0 ? '\n' : ''}
                {line.map((token, j) => (
                  <span
                    key={j}
                    style={
                      {
                        '--day': token.htmlStyle?.color,
                        '--night': token.htmlStyle?.['--shiki-dark'],
                      } as CSSProperties
                    }
                  >
                    {token.content}
                  </span>
                ))}
              </Fragment>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
