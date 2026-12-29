'use client';

import { useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button, IconButton } from './button';
import { Heading } from './primitives';

type Props = {
  trigger: string;
  title: string;
  closeLabel: string;
  children: ReactNode;
};

export function Dialog({ trigger, title, closeLabel, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {trigger}
      </Button>
      <dialog ref={dialog} aria-labelledby={titleId} className="ui-dialog">
        <div className="flex items-center justify-between gap-4">
          <Heading level={2} id={titleId}>
            {title}
          </Heading>
          <IconButton label={closeLabel} onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" size={20} />
          </IconButton>
        </div>
        {children}
      </dialog>
    </>
  );
}
