import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const inputClass =
  'block w-full min-h-touch rounded-lg border-2 border-border bg-surface px-3 py-2 text-base text-text placeholder:text-muted focus-visible:border-focus';

type FieldProps = {
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
};

/** Label above the field, never a placeholder (F.4); error linked and announced. */
export const TextField = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & FieldProps
>(function TextField({ label, error, hint, required, className, id, ...props }, ref) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={fieldId} className="font-medium">
        {label}
        {required ? <span className="ml-1 text-sm font-normal text-muted">(required)</span> : null}
      </label>
      {hint ? (
        <div id={hintId} className="text-sm text-muted">
          {hint}
        </div>
      ) : null}
      <input
        ref={ref}
        id={fieldId}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
        }
        required={required}
        {...props}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
});

export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps
>(function TextAreaField({ label, error, hint, required, className, id, ...props }, ref) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errorId = `${fieldId}-error`;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={fieldId} className="font-medium">
        {label}
        {required ? <span className="ml-1 text-sm font-normal text-muted">(required)</span> : null}
      </label>
      {hint ? <div className="text-sm text-muted">{hint}</div> : null}
      <textarea
        ref={ref}
        id={fieldId}
        className={cn(inputClass, 'min-h-[88px]')}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        required={required}
        {...props}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
});

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-center gap-1 text-sm text-danger">
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

export function FormAlert({
  message,
  children,
}: {
  message?: string | null;
  children?: ReactNode;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border-2 border-danger bg-danger/5 p-3 text-text"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />
      <div className="flex flex-col gap-2">
        <span>{message}</span>
        {children}
      </div>
    </div>
  );
}

export { inputClass };
