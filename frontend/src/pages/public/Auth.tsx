import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Info, KeyRound } from 'lucide-react';
import { LANGUAGES, useI18n, type Lang } from '../../i18n';
import { useAuth, homeFor } from '../../contexts/AuthContext';
import { toApiError } from '../../services/api';
import { Alert, Button, Checkbox, Input, Select } from '../../components/ui';
import { LogoMark } from '../../components/brand';
import { useSystem } from '../../contexts/SystemContext';

function PasswordToggle({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onToggle} className="grid size-10 place-items-center rounded-lg text-ink-faint hover:bg-sand" aria-label={show ? t('common.hidePassword') : t('common.showPassword')} aria-pressed={show}>
      {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
    </button>
  );
}

function AuthShell({ title, subtitle, children, aside }: { title: string; subtitle: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_0.85fr] lg:py-16">
      <div className="card p-6 sm:p-10">
        <LogoMark className="mb-6 size-11" />
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-2 text-ink-soft">{subtitle}</p>
        <div className="mt-8">{children}</div>
      </div>
      {aside && <aside className="space-y-4">{aside}</aside>}
    </div>
  );
}

const DEMO = [
  { role: 'Survivor', email: 'demo@safeher.demo', pw: 'SafeHerDemo2026' },
  { role: 'Organisation (Demo legal aid)', email: 'org@safeher.demo', pw: 'SafeHerOrg2026' },
  { role: 'Responder (Demo volunteer)', email: 'volunteer@safeher.demo', pw: 'SafeHerResp2026' },
  { role: 'Admin', email: 'admin@safeher.demo', pw: 'SafeHerAdmin2026' },
];

export function Login() {
  const { t } = useI18n();
  const { login, sessionExpired } = useAuth();
  const system = useSystem();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({ email: z.string().email(t('validation.email')), password: z.string().min(1, t('validation.required')) });
  const { register, handleSubmit, setValue, formState } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const u = await login(v.email, v.password);
      const from = loc.state?.from;
      nav(from && from.startsWith(homeFor(u.role)) ? from : homeFor(u.role), { replace: true });
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'NETWORK' ? t('common.offline') : err.status === 401 ? err.message : t('common.error'));
    }
  });

  return (
    <AuthShell
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      aside={
        <>
          <Alert tone="info" title={t('auth.safetyTip')} />
          {system?.mode === 'demo' && (
          <div className="card p-5">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
              <KeyRound className="size-4 text-rose-500" /> {t('auth.demoTitle')}
            </p>
            <ul className="space-y-2">
              {DEMO.map((d) => (
                <li key={d.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('email', d.email);
                      setValue('password', d.pw);
                    }}
                    className="w-full rounded-xl border border-line px-3 py-2.5 text-left text-sm hover:border-plum-300 hover:bg-plum-50"
                  >
                    <span className="block font-semibold text-ink">{d.role}</span>
                    <span className="text-ink-faint">{d.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          )}
        </>
      }
    >
      {sessionExpired && <Alert tone="warning" className="mb-5" title={t('auth.sessionExpired')} />}
      {error && <Alert tone="danger" className="mb-5" title={error} />}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Input label={t('auth.email')} type="email" autoComplete="email" {...register('email')} error={formState.errors.email?.message} />
        <Input
          label={t('auth.password')}
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          {...register('password')}
          error={formState.errors.password?.message}
          trailing={<PasswordToggle show={show} onToggle={() => setShow((s) => !s)} />}
        />
        <Button type="submit" size="lg" block loading={formState.isSubmitting}>
          {t('auth.submitLogin')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="font-semibold text-plum-700 hover:underline">
          {t('auth.submitRegister')}
        </Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const { t, lang, setLang } = useI18n();
  const { register: doRegister } = useAuth();
  const nav = useNavigate();
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({
    displayName: z.string().trim().min(1, t('validation.required')).max(80, t('validation.tooLong')),
    email: z.string().email(t('validation.email')),
    password: z.string().min(10, t('validation.password')).refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), t('validation.password')),
    phone: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || /^\+?[\d\s-]{9,16}$/.test(v), t('validation.phone')),
    preferredLanguage: z.enum(['en', 'am', 'om', 'ti']),
    acceptTerms: z.boolean().refine((v) => v, t('validation.terms')),
  });
  type F = z.infer<typeof schema>;
  const { register, handleSubmit, formState, setError: setFieldError } = useForm<F>({
    resolver: zodResolver(schema),
    defaultValues: { preferredLanguage: lang, acceptTerms: false },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const u = await doRegister({ ...v, phone: v.phone || undefined });
      setLang(v.preferredLanguage as Lang);
      nav(homeFor(u.role), { replace: true });
    } catch (e) {
      const err = toApiError(e);
      if (err.details) err.details.forEach((d) => setFieldError(d.path as keyof F, { message: d.message }));
      setError(err.code === 'NETWORK' ? t('common.offline') : err.message || t('common.error'));
    }
  });

  return (
    <AuthShell
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      aside={
        <>
          <Alert tone="info" title={t('landing.privacyTitle')}>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>{t('landing.privacy.p1')}</li>
              <li>{t('landing.privacy.p2')}</li>
              <li>{t('landing.privacy.p3')}</li>
            </ul>
          </Alert>
          <Alert tone="neutral" title={t('auth.safetyTip')} />
        </>
      }
    >
      {error && <Alert tone="danger" className="mb-5" title={error} />}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Input label={t('auth.displayName')} hint={t('auth.displayNameHint')} autoComplete="nickname" {...register('displayName')} error={formState.errors.displayName?.message} />
        <Input label={t('auth.email')} type="email" autoComplete="email" {...register('email')} error={formState.errors.email?.message} />
        <Input
          label={t('auth.password')}
          hint={t('auth.passwordRule')}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          {...register('password')}
          error={formState.errors.password?.message}
          trailing={<PasswordToggle show={show} onToggle={() => setShow((s) => !s)} />}
        />
        <Input label={t('auth.phone')} hint={t('auth.phoneHint')} optional type="tel" inputMode="tel" placeholder="09XX XXX XXX" autoComplete="tel" {...register('phone')} error={formState.errors.phone?.message} />
        <Select label={t('auth.language')} {...register('preferredLanguage')}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native}
            </option>
          ))}
        </Select>
        <Checkbox
          {...register('acceptTerms')}
          error={formState.errors.acceptTerms?.message}
          label={
            <>
              {t('auth.acceptTerms')} —{' '}
              <Link to="/privacy" target="_blank" className="font-semibold text-plum-700 underline">
                {t('auth.termsLink')}
              </Link>
            </>
          }
        />
        <Button type="submit" size="lg" block loading={formState.isSubmitting}>
          {t('auth.submitRegister')}
        </Button>
      </form>
      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-sm text-ink-soft">
        <Info className="size-4" aria-hidden /> {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-plum-700 hover:underline">
          {t('auth.submitLogin')}
        </Link>
      </p>
    </AuthShell>
  );
}
