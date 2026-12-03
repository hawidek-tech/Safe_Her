import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Accessibility, FlaskConical, KeyRound, Mic, Play, ShieldAlert, Siren, Trash2, User as UserIcon } from 'lucide-react';
import { LANGUAGES, useI18n, type Lang } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';
import { useEmergency } from '../../contexts/EmergencyContext';
import { usePrefs } from '../../contexts/PreferencesContext';
import { authService, emergencyService, settingsService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync } from '../../hooks/misc';
import { getRecognitionCtor } from '../../hooks/useSpeech';
import { useVoiceTrigger } from '../../hooks/useVoiceTrigger';
import { Alert, Badge, Button, Card, CardTitle, Input, PageHeader, Select, Toggle } from '../../components/ui';
import type { Settings as S } from '../../types';

/** Practice mode: listens for the phrase but only reports a match — never sends an alert. */
function SafeWordTest({ phrase, lang }: { phrase: string; lang: string }) {
  const { t } = useI18n();
  const [result, setResult] = useState<'matched' | null>(null);
  const v = useVoiceTrigger({ phrase: phrase || null, lang, onTrigger: () => setResult('matched') });
  if (!v.supported || !phrase) return null;
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-plum-200 p-4">
      <p className="text-sm font-semibold">{t('safeword.testMode')}</p>
      <p className="text-xs text-ink-faint">{t('safeword.testIntro')}</p>
      {v.listening && <p className="flex items-center gap-2 text-sm font-semibold text-plum-700" role="status"><Mic className="pulse-dot size-4" />{t('safeword.testListening')}</p>}
      {v.listening && v.lastHeard && <p className="text-xs text-ink-faint">{t('voice.heard', { text: v.lastHeard.slice(-60) })}</p>}
      {result === 'matched' && <Alert tone="success" title={t('safeword.testMatched')} />}
      {!v.listening && v.lastHeard && result !== 'matched' && <Alert tone="neutral" title={t('safeword.testNotMatched')} />}
      {v.error && <Alert tone="danger" title={t('voice.micDenied')} />}
      <Button size="sm" variant={v.listening ? 'outline' : 'soft'} onClick={() => { setResult(null); if (v.listening) v.stop(); else v.start(); }}>
        {v.listening ? t('voice.stopListening') : t('safeword.testStart')}
      </Button>
    </div>
  );
}

export default function Settings() {
  const { t, setLang, formatDate } = useI18n();
  const { user, setUser, logout } = useAuth();
  const { settings, setSettings } = useEmergency();
  const { prefs, update: updatePrefs } = usePrefs();
  const nav = useNavigate();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [name, setName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState('');
  const [phrase, setPhrase] = useState(settings?.voice.phrase ?? '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [del, setDel] = useState({ password: '', confirm: '' });
  const consents = useAsync(() => authService.consents());
  const audio = useAsync(() => emergencyService.listAudio());
  useEffect(() => {
    if (settings) setPhrase(settings.voice.phrase ?? '');
  }, [settings?.voice.phrase]); // eslint-disable-line react-hooks/exhaustive-deps

  const flash = (tone: 'success' | 'danger', text: string) => {
    setMsg({ tone, text });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const run = async (fn: () => Promise<unknown>, ok = t('common.saved')) => {
    try {
      await fn();
      flash('success', ok);
    } catch (e) {
      flash('danger', toApiError(e).message);
    }
  };
  const device = (p: Partial<S['device']>) =>
    run(async () => {
      setSettings(await settingsService.updateDevice(p));
      consents.reload();
    });
  const voice = (p: Parameters<typeof settingsService.updateVoice>[0]) =>
    run(async () => {
      setSettings(await settingsService.updateVoice(p));
      consents.reload();
    });

  const a11y = (p: Partial<typeof prefs>) => {
    updatePrefs(p);
    settingsService.updateDevice(p).then(setSettings).catch(() => undefined);
  };

  if (!settings || !user) return null;
  const d = settings.device;

  return (
    <div>
      <PageHeader title={t('settings.title')} />
      {msg && <Alert tone={msg.tone} className="mb-5" title={msg.text} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<UserIcon className="size-4" />}>{t('settings.profile')}</CardTitle>
          <div className="space-y-4">
            <Input label={t('settings.displayName')} value={name} onChange={(e) => setName(e.target.value)} />
            <Input label={t('settings.phone')} hint={user.phoneMasked ? `${user.phoneMasked} — ${t('auth.phoneHint')}` : t('auth.phoneHint')} type="tel" placeholder="09XX XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Select
              label={t('settings.language')}
              value={user.preferredLanguage}
              onChange={(e) => run(async () => { const u = await authService.updateMe({ preferredLanguage: e.target.value }); setUser(u); setLang(e.target.value as Lang); })}
            >
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => run(async () => { setUser(await authService.updateMe({ displayName: name, ...(phone ? { phone } : {}) })); setPhone(''); })}>{t('common.save')}</Button>
              {user.hasPhone && <Button variant="ghost" onClick={() => run(async () => setUser(await authService.updateMe({ phone: null })))}>{t('common.delete')}: {t('settings.phone')}</Button>}
            </div>
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Siren className="size-4" />}>{t('settings.emergency')}</CardTitle>
          <div className="space-y-3">
            <Select label={t('settings.locationMode')} value={d.locationSharingMode} onChange={(e) => device({ locationSharingMode: e.target.value as S['device']['locationSharingMode'] })}>
              {(['ASK', 'ALWAYS', 'NEVER'] as const).map((m) => <option key={m} value={m}>{t(`settings.locationModes.${m}`)}</option>)}
            </Select>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label={t('settings.holdMs')} value={d.holdToActivateMs} onChange={(e) => device({ holdToActivateMs: Number(e.target.value) })}>
                {[1000, 2000, 3000].map((ms) => <option key={ms} value={ms}>{t('settings.seconds', { n: ms / 1000 })}</option>)}
              </Select>
              <Select label={t('settings.cancelWindow')} value={d.cancelWindowSeconds} onChange={(e) => device({ cancelWindowSeconds: Number(e.target.value) })}>
                {[0, 5, 10, 15].map((s) => <option key={s} value={s}>{t('settings.seconds', { n: s })}</option>)}
              </Select>
            </div>
            <Toggle label={t('settings.rapidPress')} checked={d.rapidPressEnabled} onChange={(v) => device({ rapidPressEnabled: v })} />
            <Toggle label={t('settings.shareName')} hint={t('settings.shareNameHint')} checked={d.shareNameInAlerts} onChange={(v) => device({ shareNameInAlerts: v })} />
            <Toggle label={t('settings.audioAllowed')} hint={t('settings.audioHint')} checked={d.audioRecordingAllowed} onChange={(v) => device({ audioRecordingAllowed: v })} />
            <Toggle label={t('settings.responderAssist')} hint={t('settings.responderAssistHint')} checked={d.responderAssistEnabled} onChange={(v) => device({ responderAssistEnabled: v })} />
            <div className="rounded-xl bg-linen p-3 text-sm">
              <p className="mb-2 font-semibold">{t('settings.providers')}</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(settings.providers).map(([ch, p]) => (
                  <Badge key={ch} tone={p.simulated ? 'rose' : 'ok'} icon={p.simulated ? <FlaskConical className="size-3" /> : undefined}>
                    {t(`sos.channel.${ch}`)}: {p.simulated ? t('common.simulated') : p.provider}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card id="voice">
          <CardTitle icon={<Mic className="size-4" />}>{t('safeword.title')}</CardTitle>
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">{t('safeword.intro')}</p>
            {!getRecognitionCtor() && <Alert tone="warning" title={t('voice.unsupported')} />}
            <Input label={t('voice.phrase')} hint={t('voice.phraseHint')} value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
            <Select label={t('voice.language')} value={settings.voice.language} onChange={(e) => voice({ language: e.target.value })}>
              {LANGUAGES.map((l) => <option key={l.speech} value={l.speech}>{l.native}</option>)}
            </Select>
            <p className="text-xs text-ink-faint">{t('voice.amharicNote')}</p>
            <Toggle
              label={t('voice.enable')}
              checked={settings.voice.enabled}
              disabled={!phrase.trim() && !settings.voice.phrase}
              onChange={(v) => voice({ enabled: v, ...(phrase.trim() !== (settings.voice.phrase ?? '') ? { phrase: phrase.trim() } : {}) })}
            />
            <Button variant="outline" onClick={() => voice({ phrase: phrase.trim() })} disabled={phrase.trim() === (settings.voice.phrase ?? '')}>{t('common.save')}</Button>
            <SafeWordTest phrase={settings.voice.phrase ?? ''} lang={settings.voice.language} />
            <p className="text-xs leading-relaxed text-ink-faint">{t('safeword.safeguards')}</p>
            <p className="text-xs leading-relaxed text-ink-faint">{t('voice.limits')}</p>
            <p className="text-xs leading-relaxed text-ink-faint">{t('safeword.notInvisible')}</p>
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Accessibility className="size-4" />}>{t('settings.accessibility')}</CardTitle>
          <Toggle label={t('settings.highContrast')} checked={prefs.highContrast} onChange={(v) => a11y({ highContrast: v })} />
          <Toggle label={t('settings.reducedMotion')} checked={prefs.reducedMotion} onChange={(v) => a11y({ reducedMotion: v })} />
          <Toggle label={t('settings.readAloud')} checked={prefs.readAloud} onChange={(v) => a11y({ readAloud: v })} />
          <div className="mt-3">
            <label htmlFor="scale" className="text-sm font-semibold">{t('settings.textSize')}: {prefs.textScale}%</label>
            <input id="scale" type="range" min={90} max={150} step={10} value={prefs.textScale} onChange={(e) => a11y({ textScale: Number(e.target.value) })} className="mt-2 w-full accent-plum-700" />
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Play className="size-4" />}>{t('audio.listTitle')}</CardTitle>
          {audio.data?.length ? (
            <ul className="space-y-3">
              {audio.data.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-linen p-3 text-sm">
                  <span>{formatDate(a.createdAt)} · {Math.round(a.sizeBytes / 1024)} KB</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" icon={<Play className="size-4" />} onClick={async () => { const b = await emergencyService.audioBlob(a.id); new Audio(URL.createObjectURL(b)).play(); }}>{t('audio.play')}</Button>
                    <Button size="sm" variant="ghost" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => run(async () => { await emergencyService.deleteAudio(a.id); audio.reload(); })}>{t('audio.remove')}</Button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">{t('common.none')}</p>
          )}
          <p className="mt-3 text-xs text-ink-faint">{t('audio.retention', { days: 30 })}</p>
        </Card>

        <Card>
          <CardTitle icon={<KeyRound className="size-4" />}>{t('settings.security')}</CardTitle>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await authService.changePassword(pw.current, pw.next); setPw({ current: '', next: '' }); }, t('settings.passwordChanged')); }}>
            <Input label={t('settings.currentPassword')} type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            <Input label={t('settings.newPassword')} hint={t('auth.passwordRule')} type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <Button type="submit" variant="outline" disabled={!pw.current || pw.next.length < 10}>{t('settings.changePassword')}</Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle icon={<ShieldAlert className="size-4" />}>{t('settings.privacyData')}</CardTitle>
          <h3 className="mb-2 font-sans text-sm font-semibold tracking-normal">{t('settings.consentHistory')}</h3>
          <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {consents.data?.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2">{t(`settings.consentType.${c.type}`)}</td>
                    <td className="px-3 py-2"><Badge tone={c.granted && !c.revokedAt ? 'ok' : 'neutral'}>{c.granted && !c.revokedAt ? t('settings.granted') : t('settings.revoked')}</Badge></td>
                    <td className="px-3 py-2 text-ink-faint">{formatDate(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6 rounded-2xl border border-ember-100 bg-ember-50/60 p-5">
            <h3 className="font-sans font-semibold tracking-normal text-ember-700">{t('settings.deleteAccount')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('settings.deleteWarn')}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Input label={t('auth.password')} type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} />
              <Input label={t('settings.typeDelete')} value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} autoComplete="off" />
            </div>
            <Button
              className="mt-4"
              variant="danger"
              disabled={del.confirm !== 'DELETE' || !del.password}
              onClick={() => run(async () => { await authService.deleteAccount(del.password); await logout().catch(() => undefined); nav('/', { replace: true }); })}
            >
              {t('settings.deleteAccount')}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
