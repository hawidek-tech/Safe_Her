import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MapPin, Pause, Pencil, Play, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useI18n } from '../../i18n';
import { contactService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync } from '../../hooks/misc';
import { Alert, Badge, Button, Checkbox, EmptyState, Input, Modal, PageHeader, Spinner } from '../../components/ui';
import type { Channel, Contact } from '../../types';

const CHANNELS: Channel[] = ['SMS', 'PUSH', 'VOICE'];

function ContactForm({ initial, onDone }: { initial?: Contact; onDone: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({
    name: z.string().trim().min(1, t('validation.required')).max(60, t('validation.tooLong')),
    phone: z.string().trim().regex(/^\+?[\d\s-]{9,16}$/, t('validation.phone')),
    relationship: z.string().trim().max(40).optional(),
    channels: z.array(z.enum(['SMS', 'PUSH', 'VOICE'])).min(1, t('validation.required')),
    canReceiveLocation: z.boolean(),
  });
  type F = z.infer<typeof schema>;
  const { register, handleSubmit, formState, watch, setValue } = useForm<F>({
    resolver: zodResolver(schema),
    defaultValues: initial
      ? { name: initial.name, phone: initial.phone, relationship: initial.relationship ?? '', channels: initial.channels, canReceiveLocation: initial.canReceiveLocation }
      : { channels: ['SMS'], canReceiveLocation: false },
  });
  const channels = watch('channels') ?? [];
  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      if (initial) await contactService.update(initial.id, v);
      else await contactService.create(v);
      onDone();
    } catch (e) {
      setError(toApiError(e).message);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error && <Alert tone="danger" title={error} />}
      <Input label={t('contacts.name')} {...register('name')} error={formState.errors.name?.message} autoComplete="off" />
      <Input label={t('contacts.phone')} type="tel" inputMode="tel" placeholder="09XX XXX XXX" {...register('phone')} error={formState.errors.phone?.message} autoComplete="off" />
      <Input label={t('contacts.relationship')} optional {...register('relationship')} autoComplete="off" />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('contacts.channels')}</legend>
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map((c) => {
            const on = channels.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setValue('channels', on ? channels.filter((x) => x !== c) : [...channels, c], { shouldValidate: true })}
                className={`h-10 rounded-full border px-4 text-sm font-semibold ${on ? 'border-juniper-700 bg-juniper-700 text-white' : 'border-line bg-white text-ink-soft'}`}
              >
                {t(`sos.channel.${c}`)}
              </button>
            );
          })}
        </div>
        {formState.errors.channels && <p className="mt-1 text-sm text-ember-600">{formState.errors.channels.message}</p>}
      </fieldset>
      <Checkbox label={t('contacts.canReceiveLocation')} {...register('canReceiveLocation')} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" loading={formState.isSubmitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

function VerifyModal({ contact, onClose }: { contact: Contact; onClose: (changed: boolean) => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ simulated: boolean; simulatedCode?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={() => onClose(false)} title={`${t('contacts.verify')} — ${contact.name}`}>
      <div className="space-y-4">
        {error && <Alert tone="danger" title={error} />}
        {!sent ? (
          <Button onClick={() => run(async () => setSent(await contactService.startVerify(contact.id)))} loading={busy}>{t('contacts.verify')}</Button>
        ) : (
          <>
            <p className="text-sm text-ink-soft">{t('contacts.verifyIntro')}</p>
            {sent.simulatedCode && <Alert tone="warning" title={t('contacts.simulatedCode', { code: sent.simulatedCode })} />}
            <Input label={t('contacts.code')} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <Button onClick={() => run(async () => { await contactService.confirmVerify(contact.id, code); onClose(true); })} disabled={code.length !== 6} loading={busy}>
              {t('common.confirm')}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

export default function Contacts() {
  const { t } = useI18n();
  const { data, loading, reload, error } = useAsync(() => contactService.list());
  const [editing, setEditing] = useState<Contact | 'new' | null>(null);
  const [verifying, setVerifying] = useState<Contact | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Contact | null>(null);

  return (
    <div>
      <PageHeader
        title={t('contacts.title')}
        intro={t('contacts.intro')}
        actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setEditing('new')} disabled={(data?.length ?? 0) >= 5}>{t('contacts.add')}</Button>}
      />
      <p className="-mt-4 mb-6 text-sm text-ink-faint">{t('contacts.limit')}</p>
      {error && <Alert tone="danger" title={t('common.error')} />}
      {loading && !data && <Spinner />}
      {data && data.length === 0 && (
        <EmptyState icon={<Users />} title={t('contacts.empty')} action={<Button onClick={() => setEditing('new')}>{t('contacts.add')}</Button>}>
          {t('dashboard.contactsNone')}
        </EmptyState>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {data?.map((c) => (
          <li key={c.id} className={`card p-5 ${c.isActive ? '' : 'opacity-70'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-juniper-100 font-bold text-juniper-800">{c.name[0]?.toUpperCase()}</span>
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-ink-faint">{c.phoneMasked}{c.relationship ? ` · ${c.relationship}` : ''}</p>
                </div>
              </div>
              <Badge tone={c.isActive ? 'ok' : 'neutral'}>{c.isActive ? t('contacts.active') : t('contacts.inactive')}</Badge>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {c.channels.map((ch) => <Badge key={ch} tone="juniper">{t(`sos.channel.${ch}`)}</Badge>)}
              {c.canReceiveLocation && <Badge tone="info" icon={<MapPin className="size-3" />}>{t('sos.locationSharing')}</Badge>}
              <Badge tone={c.verified ? 'ok' : 'warn'} icon={c.verified ? <ShieldCheck className="size-3" /> : undefined}>{c.verified ? t('contacts.verified') : t('contacts.unverified')}</Badge>
              {c.channels.includes('PUSH') && !c.hasDevice && <Badge tone="neutral">{t('contacts.noDevice')}</Badge>}
            </div>
            <div className="mt-5 flex flex-wrap gap-1 border-t border-line pt-3">
              <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setEditing(c)}>{t('common.edit')}</Button>
              {!c.verified && <Button size="sm" variant="ghost" icon={<ShieldCheck className="size-4" />} onClick={() => setVerifying(c)}>{t('contacts.verify')}</Button>}
              <Button size="sm" variant="ghost" icon={c.isActive ? <Pause className="size-4" /> : <Play className="size-4" />} onClick={async () => { await contactService.update(c.id, { isActive: !c.isActive }); reload(); }}>
                {c.isActive ? t('contacts.pause') : t('contacts.resume')}
              </Button>
              <Button size="sm" variant="ghost" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(c)}>{t('common.delete')}</Button>
            </div>
          </li>
        ))}
      </ul>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? t('contacts.add') : t('common.edit')}>
        {editing && <ContactForm initial={editing === 'new' ? undefined : editing} onDone={() => { setEditing(null); reload(); }} />}
      </Modal>
      {verifying && <VerifyModal contact={verifying} onClose={(changed) => { setVerifying(null); if (changed) reload(); }} />}
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={t('contacts.deleteConfirm')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={async () => { await contactService.remove(confirmDelete!.id); setConfirmDelete(null); reload(); }}>{t('common.delete')}</Button>
          </>
        }
      >
        <p>{confirmDelete?.name}</p>
      </Modal>
    </div>
  );
}
