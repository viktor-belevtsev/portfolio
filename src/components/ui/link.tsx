import type { ComponentProps } from 'react';
import { Link as LocalizedLink } from '@/i18n/navigation';

type Props = ComponentProps<typeof LocalizedLink> & {
  variant?: 'text' | 'nav' | 'primary';
};

export function Link({ variant = 'text', className = '', ...props }: Props) {
  return <LocalizedLink className={`ui-link ui-link--${variant} ${className}`} {...props} />;
}

export function SkipLink({ label }: { label: string }) {
  return (
    <a className="ui-skip" href="#content">
      {label}
    </a>
  );
}
