import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { useI18n } from '../../i18n';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------------- Button ----------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'outline';
const variants: Record<Variant, string> = {
  primary: 'bg-juniper-700 text-white hover:bg-juniper-800 shadow-sm',
  secondary: 'bg-saffron-400 text-ink hover:bg-saffron-500',
  soft: 'bg-juniper-50 text-juniper-800 hover:bg-juniper-100',
  outline: 'border border-line bg-white text-ink hover:border-juniper-300 hover:bg-juniper-50',
  ghost: 'text-ink-soft hover:bg-sand hover:text-ink',
  danger: 'bg-ember-600 text-white hover:bg-ember-700 shadow-sm',
};
const sizes = { sm: 'h-9 px-3 text-sm gap-1.5', md: 'h-11 px-5 text-[0.95rem] gap-2', lg: 'h-14 px-7 text-base gap-2.5' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof sizes;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center rounded-xl font-semibold transition-colors duration-150 select-none',
        'disabled:opacity-55 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

// ---------------- Card ----------------
export function Card({ children, className, as: As = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' } & Record<string, unknown>) {
  return (
    <As className={cx('card p-5 sm:p-6', className)} {...rest}>
      {children}
    </As>
  );
}

export function CardTitle({ children, icon, action }: { children: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 font-sans text-base font-semibold tracking-normal text-ink">
        {icon && <span className="grid size-8 place-items-center rounded-lg bg-juniper-50 text-juniper-700">{icon}</span>}
        {children}
      </h2>
      {action}
    </div>
  );
}

// ---------------- Form fields ----------------
interface FieldWrap {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
}
function FieldShell({ id, label, hint, error, optional, children }: FieldWrap & { id: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
        {optional && <span className="ml-1.5 font-normal text-ink-faint">({t('common.optional')})</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-faint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="flex items-center gap-1.5 text-sm font-medium text-ember-600">
          <XCircle className="size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
    </div>
  );
}
const inputCls =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-ink-faint/70 ' +
  'transition-colors focus:border-juniper-500 focus:outline-none focus:ring-4 focus:ring-juniper-100 aria-[invalid=true]:border-ember-500';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldWrap & { trailing?: ReactNode }>(function Input(
  { label, hint, error, optional, trailing, id: idProp, className, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={cx(inputCls, 'h-12', !!trailing && 'pr-12', className)}
          {...rest}
        />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
    </FieldShell>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrap>(function Textarea(
  { label, hint, error, optional, id: idProp, className, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        ref={ref}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className={cx(inputCls, 'min-h-32 resize-y leading-relaxed', className)}
        {...rest}
      />
    </FieldShell>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldWrap>(function Select(
  { label, hint, error, optional, id: idProp, className, children, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <select ref={ref} id={id} aria-invalid={!!error} className={cx(inputCls, 'h-12 appearance-none bg-[length:1rem] pr-10', className)} {...rest}>
        {children}
      </select>
    </FieldShell>
  );
});

export const Checkbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: ReactNode; error?: string }>(
  function Checkbox({ label, hint, error, id: idProp, className, ...rest }, ref) {
    const auto = useId();
    const id = idProp ?? auto;
    return (
      <div className={className}>
        <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl py-1">
          <input
            ref={ref}
            id={id}
            type="checkbox"
            aria-invalid={!!error}
            className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md border-line accent-juniper-700"
            {...rest}
          />
          <span>
            <span className="block text-[0.95rem] font-medium text-ink">{label}</span>
            {hint && <span className="mt-0.5 block text-sm text-ink-faint">{hint}</span>}
          </span>
        </label>
        {error && (
          <p role="alert" className="ml-8 mt-1 text-sm font-medium text-ember-600">
            {error}
          </p>
        )}
      </div>
    );
  },
);

export function Toggle({ checked, onChange, label, hint, disabled, id: idProp }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean; id?: string }) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div>
        <label htmlFor={id} className="block cursor-pointer text-[0.95rem] font-medium text-ink">
          {label}
        </label>
        {hint && <p className="mt-0.5 text-sm text-ink-faint">{hint}</p>}
      </div>
      <button
        id={id}
        role="switch"
        type="button"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-juniper-600' : 'bg-line',
        )}
      >
        <span className={cx('inline-block size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-6' : 'translate-x-1')} />
      </button>
    </div>
  );
}

export function RadioCard({ name, value, checked, onChange, title, hint, icon }: { name: string; value: string; checked: boolean; onChange: (v: string) => void; title: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
        checked ? 'border-juniper-500 bg-juniper-50 ring-2 ring-juniper-100' : 'border-line bg-white hover:border-juniper-300',
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="mt-1 size-4 accent-juniper-700" />
      {icon && <span className="text-juniper-700">{icon}</span>}
      <span>
        <span className="block font-semibold text-ink">{title}</span>
        {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}

// ---------------- Feedback ----------------
const alertStyles = {
  info: { cls: 'bg-info-bg text-info border-info/20', Icon: Info },
  success: { cls: 'bg-ok-bg text-ok border-ok/20', Icon: CheckCircle2 },
  warning: { cls: 'bg-warn-bg text-warn border-warn/20', Icon: AlertTriangle },
  danger: { cls: 'bg-ember-50 text-ember-700 border-ember-100', Icon: XCircle },
  neutral: { cls: 'bg-sand text-ink-soft border-line', Icon: Info },
};
export function Alert({ tone = 'info', title, children, className, role }: { tone?: keyof typeof alertStyles; title?: ReactNode; children?: ReactNode; className?: string; role?: string }) {
  const { cls, Icon } = alertStyles[tone];
  return (
    <div role={role ?? (tone === 'danger' ? 'alert' : 'status')} className={cx('flex gap-3 rounded-xl border px-4 py-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-[1.1rem] shrink-0" aria-hidden />
      <div className="space-y-0.5 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-ink-soft [&_strong]:text-ink">{children}</div>}
      </div>
    </div>
  );
}

const badgeTones = {
  neutral: 'bg-sand text-ink-soft',
  juniper: 'bg-juniper-50 text-juniper-800',
  ok: 'bg-ok-bg text-ok',
  warn: 'bg-warn-bg text-warn',
  danger: 'bg-ember-50 text-ember-700',
  info: 'bg-info-bg text-info',
  saffron: 'bg-saffron-50 text-saffron-700',
};
export function Badge({ tone = 'neutral', children, icon, className }: { tone?: keyof typeof badgeTones; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', badgeTones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-ink-faint">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label ?? t('common.loading')}</span>
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center">
      {icon && <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-juniper-50 text-juniper-600">{icon}</div>}
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-soft">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, intro, actions, eyebrow }: { title: ReactNode; intro?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2.1rem]">{title}</h1>
        {intro && <p className="mt-2 text-[0.98rem] leading-relaxed text-ink-soft">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

// ---------------- Modal ----------------
export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' }) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={cx('fade-up max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-[var(--shadow-lift)] sm:rounded-3xl', size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg')}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-white px-6 py-4">
          <h2 id="modal-title" className="text-xl font-semibold">
            {title}
          </h2>
          <button data-close onClick={onClose} className="grid size-9 place-items-center rounded-lg text-ink-faint hover:bg-sand" aria-label={t('common.close')}>
            <X className="size-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-linen/60 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, icon, tone = 'juniper', hint }: { label: ReactNode; value: ReactNode; icon?: ReactNode; tone?: 'juniper' | 'ember' | 'saffron' | 'info'; hint?: ReactNode }) {
  const tones = { juniper: 'bg-juniper-50 text-juniper-700', ember: 'bg-ember-50 text-ember-600', saffron: 'bg-saffron-50 text-saffron-700', info: 'bg-info-bg text-info' };
  return (
    <div className="card flex items-start gap-4 p-5">
      {icon && <span className={cx('grid size-11 shrink-0 place-items-center rounded-xl', tones[tone])}>{icon}</span>}
      <div>
        <p className="text-sm text-ink-soft">{label}</p>
        <p className="mt-0.5 font-display text-3xl font-semibold text-ink">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
      </div>
    </div>
  );
}
