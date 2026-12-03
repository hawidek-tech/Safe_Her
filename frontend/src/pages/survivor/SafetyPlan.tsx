import { useEffect, useState } from 'react';
import { Lock, Plus, Save, Trash2, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { safetyPlanService } from '../../services';
import { toApiError } from '../../services/api';
import { Alert, Button, Card, Input, Modal, PageHeader, Spinner, Textarea } from '../../components/ui';
import type { SafetyPlanContent } from '../../types';

function ListEditor({ label, hint, items, onChange, max }: { label: string; hint: string; items: string[]; onChange: (v: string[]) => void; max: number }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const add = () => {
    if (!draft.trim() || items.length >= max) return;
    onChange([...items, draft.trim()]);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((it, i) => (
          <li key={`${it}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-plum-50 py-1 pl-3 pr-1 text-sm text-plum-800">
            {it}
            <button type="button" aria-label={`${t('safetyPlan.removeItem')}: ${it}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid size-6 place-items-center rounded-full hover:bg-plum-100">
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Input label={<span className="sr-only">{label}</span>} hint={hint} value={draft} maxLength={200} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button variant="soft" className="mt-1.5 self-start" icon={<Plus className="size-4" />} onClick={add} disabled={!draft.trim() || items.length >= max}>{t('safetyPlan.addItem')}</Button>
      </div>
    </div>
  );
}

export default function SafetyPlan() {
  const { t, formatDate } = useI18n();
  const [plan, setPlan] = useState<SafetyPlanContent | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    safetyPlanService.get().then((r) => { setPlan(r.plan); setSavedAt(r.updatedAt); }).catch((e) => setMsg({ tone: 'danger', text: toApiError(e).message }));
  }, []);

  if (!plan) return msg ? <Alert tone="danger" title={msg.text} /> : <Spinner />;
  const set = (p: Partial<SafetyPlanContent>) => setPlan({ ...plan, ...p });
  const save = async () => {
    setBusy(true);
    try {
      const r = await safetyPlanService.save(plan);
      setSavedAt(r.updatedAt);
      setMsg({ tone: 'success', text: t('common.saved') });
    } catch (e) {
      setMsg({ tone: 'danger', text: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title={t('safetyPlan.title')} intro={t('safetyPlan.intro')} />
      <Alert tone="neutral" className="mb-5" title={t('safetyPlan.deviceWarning')} />
      {msg && <Alert tone={msg.tone} className="mb-5" title={msg.text} />}
      <Card className="space-y-6">
        <ListEditor label={t('safetyPlan.safePlaces')} hint={t('safetyPlan.safePlacesHint')} items={plan.safePlaces} onChange={(v) => set({ safePlaces: v })} max={10} />
        <ListEditor label={t('safetyPlan.documents')} hint={t('safetyPlan.documentsHint')} items={plan.importantDocuments} onChange={(v) => set({ importantDocuments: v })} max={15} />
        <Input label={t('safetyPlan.codeWord')} hint={t('safetyPlan.codeWordHint')} value={plan.codeWord} maxLength={60} onChange={(e) => set({ codeWord: e.target.value })} autoComplete="off" />
        <Textarea label={t('safetyPlan.communication')} hint={t('safetyPlan.communicationHint')} className="min-h-20" maxLength={1000} value={plan.communication} onChange={(e) => set({ communication: e.target.value })} />
        <Textarea label={t('safetyPlan.emergencySteps')} hint={t('safetyPlan.emergencyStepsHint')} maxLength={2000} value={plan.emergencySteps} onChange={(e) => set({ emergencySteps: e.target.value })} />
        <Textarea label={t('safetyPlan.followUp')} hint={t('safetyPlan.followUpHint')} className="min-h-20" maxLength={1000} value={plan.followUp} onChange={(e) => set({ followUp: e.target.value })} />
        <Textarea label={t('safetyPlan.notes')} optional className="min-h-20" maxLength={2000} value={plan.notes} onChange={(e) => set({ notes: e.target.value })} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="flex items-center gap-1.5 text-sm text-ink-faint"><Lock className="size-4" />{savedAt ? t('safetyPlan.lastSaved', { time: formatDate(savedAt) }) : t('common.none')}</p>
          <div className="flex gap-2">
            <Button variant="ghost" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>{t('safetyPlan.deletePlan')}</Button>
            <Button icon={<Save className="size-4" />} loading={busy} onClick={save}>{t('common.save')}</Button>
          </div>
        </div>
      </Card>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('safetyPlan.deleteConfirm')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={async () => {
              await safetyPlanService.remove();
              setConfirm(false);
              setPlan({ safePlaces: [], importantDocuments: [], codeWord: '', communication: '', emergencySteps: '', followUp: '', notes: '' });
              setSavedAt(null);
            }}>{t('common.delete')}</Button>
          </>
        }
      >
        <p className="text-ink-soft">{t('safetyPlan.deletePlan')}</p>
      </Modal>
    </div>
  );
}
