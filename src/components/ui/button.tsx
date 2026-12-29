import type { ComponentPropsWithoutRef, ReactElement } from 'react';

type ButtonProps = ComponentPropsWithoutRef<'button'>;

export function Button({ type = 'button', className = '', ...props }: ButtonProps) {
  return <button type={type} className={`ui-button ${className}`} {...props} />;
}

type IconButtonProps = Omit<ButtonProps, 'children' | 'aria-label'> & {
  label: string;
  children: ReactElement;
};

export function IconButton({ label, children, ...props }: IconButtonProps) {
  return (
    <Button {...props} aria-label={label} className="ui-icon-button">
      {children}
    </Button>
  );
}
