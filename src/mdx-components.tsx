import { getTranslations } from 'next-intl/server';
import { CodeBlock } from '@/components/ui/code-block';
import type { MDXComponents } from 'mdx/types';

const components: MDXComponents = {
  pre: CodeBlock,
  a: (props) => <a {...props} rel="noreferrer" />,
  table: async (props) => (
    <div
      className="case-table"
      tabIndex={0}
      role="region"
      aria-label={(await getTranslations('Work'))('table')}
    >
      <table {...props} />
    </div>
  ),
  th: (props) => <th scope="col" {...props} />,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
