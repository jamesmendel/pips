import { useEffect, useRef } from 'preact/hooks';

interface Props {
  question: string;
  detail: string;
  yes: string;
  no: string;
  onYes(): void;
  onNo(): void;
}

export function Confirm({ question, detail, yes, no, onYes, onNo }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      class="confirm"
      aria-labelledby="confirm-question"
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
    >
      <h2 id="confirm-question">{question}</h2>
      <p>{detail}</p>
      <button type="button" class="button danger" onClick={onYes}>{yes}</button>
      <button type="button" class="button quiet" autofocus onClick={onNo}>{no}</button>
    </dialog>
  );
}
