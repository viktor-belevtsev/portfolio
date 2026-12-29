import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type BoxProps = ComponentPropsWithoutRef<'div'>;

export function Container({ className = '', ...props }: BoxProps) {
  return <div className={`ui-container ${className}`} {...props} />;
}

export function Card({ className = '', ...props }: BoxProps) {
  return <div className={`ui-card ${className}`} {...props} />;
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="ui-tag">{children}</span>;
}

type HeadingProps = ComponentPropsWithoutRef<'h1'> & { level: 1 | 2 | 3 | 4 | 5 | 6 };

export function Heading({ level, className = '', ...props }: HeadingProps) {
  const Element = `h${level}` as const;
  return <Element className={`ui-heading ${className}`} {...props} />;
}
