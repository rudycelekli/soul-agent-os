import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Building2, Clock, MapPin, MessageCircle, Scale, type LucideIcon } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Loading,
  Notice,
} from '../components/ui';
import { api, ApiError, errorMessage } from '../lib/api';
import { guardNavigation } from '../lib/navigation';
import { t } from '../lib/i18n';
import {
  businessFields,
  businessFieldPaths,
  longMax,
  shortMax,
  type BusinessProfile as Profile,
  type FieldPath,
  type FieldSource,
  type Section,
} from '../../shared/business-profile';

type Snapshot = {
  profile: Profile;
  sources: Partial<Record<FieldPath, FieldSource>>;
  revision: string | null;
};

type Draft = Record<FieldPath, string>;

const cards: { section: Section; title: string; icon: LucideIcon; full?: boolean }[] = [
  { section: 'identity', title: 'Business', icon: Building2, full: true },
  { section: 'location', title: 'Location', icon: MapPin },
  { section: 'contact', title: 'Contact', icon: MessageCircle },
  { section: 'legal', title: 'Legal', icon: Scale, full: true },
  { section: 'operations', title: 'Hours & policies', icon: Clock, full: true },
];

const labels: Record<string, string> = {
  taxId: 'Tax ID',
  mapsUrl: 'Google Maps link',
  whatsapp: 'WhatsApp',
};

const askText =
  'Inspect my business online and fill in the business profile. Tell me where each detail came from.';

const staleText = 'Someone changed this profile. Reload to see the latest version.';

function label(key: string) {
  if (labels[key]) return t(labels[key]);
  const words = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return t(words.charAt(0).toUpperCase() + words.slice(1));
}

function valueAt(profile: Profile, path: FieldPath) {
  const [section, key] = path.split('.') as [Section, string];
  return (profile[section] as Record<string, string | null>)[key] ?? '';
}

function toDraft(profile: Profile): Draft {
  return Object.fromEntries(
    businessFieldPaths.map((path) => [path, valueAt(profile, path)]),
  ) as Draft;
}

function sourceHost(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.host;
  } catch {
    return null;
  }
}

function SourceNote({ source }: { source?: FieldSource }) {
  if (!source || source.by !== 'agent') return null;
  const host = source.url ? sourceHost(source.url) : null;
  if (!source.url || !host) return <span className="field-hint">{t('Added by Soul')}</span>;
  return (
    <span className="field-hint">
      {t('Added by Soul from')}{' '}
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {host}
      </a>
    </span>
  );
}

function ProfileSummary({ draft }: { draft: Draft }) {
  const filled = businessFieldPaths.filter((path) => draft[path].trim() !== '').length;
  const total = businessFieldPaths.length;
  const ratio = total ? filled / total : 0;
  return (
    <section className="business-card business-profile-summary" aria-label={t('Profile')}>
      <div>
        <strong>
          {t('Your profile is {percent}% complete', { percent: Math.round(ratio * 100) })}
        </strong>
        <span
          className="business-meter"
          aria-hidden="true"
          style={{ '--meter': ratio } as CSSProperties}
        >
          <span />
        </span>
        <p>{t('Soul uses these details to answer customers, quote and post on your behalf.')}</p>
      </div>
    </section>
  );
}

export function BusinessProfile({ onAsk }: { onAsk(text: string): void }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const mounted = useRef(true);
  const allowExit = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api<Snapshot>('/api/business-profile');
      if (!mounted.current) return false;
      setData(next);
      setDraft(toDraft(next.profile));
      setLoadError('');
      return true;
    } catch (failure) {
      if (mounted.current) setLoadError(errorMessage(failure));
      return false;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changed =
    data && draft
      ? businessFieldPaths.filter((path) => draft[path].trim() !== valueAt(data.profile, path))
      : [];

  const unsaved = changed.length > 0;

  const leave = useCallback((action: () => void) => {
    allowExit.current = true;
    action();
    queueMicrotask(() => {
      allowExit.current = false;
    });
  }, []);

  const requestExit = (action: () => void) => {
    if (unsaved) setLeaving(() => action);
    else leave(action);
  };

  useEffect(() => {
    if (!unsaved) return;
    const stop = guardNavigation((_path, proceed) => {
      if (allowExit.current) return true;
      setLeaving(() => proceed);
      return false;
    });
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', unload);
    return () => {
      stop();
      window.removeEventListener('beforeunload', unload);
    };
  }, [unsaved]);

  function discardAndLeave() {
    if (!data || !leaving) return;
    const action = leaving;
    setLeaving(null);
    setDraft(toDraft(data.profile));
    leave(action);
  }

  async function saveAndLeave() {
    if (!leaving) return;
    const action = leaving;
    if (!(await save())) return;
    if (!mounted.current) return;
    setLeaving(null);
    leave(action);
  }

  async function save() {
    if (!data || !draft || !changed.length) return false;
    setSaving(true);
    setError('');
    try {
      const changes = Object.fromEntries(changed.map((path) => [path, draft[path].trim() || null]));
      await api('/api/business-profile', {
        method: 'PUT',
        body: JSON.stringify({ changes, revision: data.revision }),
      });
      return await load();
    } catch (failure) {
      if (!mounted.current) return false;
      if (failure instanceof ApiError && failure.status === 409) {
        setStale(true);
        setLeaving(null);
      } else setError(errorMessage(failure));
      return false;
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  async function reload() {
    setError('');
    if (await load()) setStale(false);
  }

  return (
    <div className="business-profile">
      <div className="business-profile-actions secondary-heading-actions">
        <Button type="button" variant="outline" onClick={() => requestExit(() => onAsk(askText))}>
          {t('Ask Soul to fill it in')}
        </Button>
        <Button
          type="button"
          disabled={!changed.length || saving || stale}
          onClick={() => void save()}
        >
          {saving ? t('Saving…') : t('Save')}
        </Button>
      </div>
      {stale && (
        <Notice>
          {t(staleText)}{' '}
          <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
            {t('Reload')}
          </Button>
        </Notice>
      )}
      {error && <Notice>{error}</Notice>}
      {loadError && (
        <>
          <Notice>{loadError}</Notice>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            {t('Retry')}
          </Button>
        </>
      )}
      {!data || !draft ? (
        !loadError && <Loading />
      ) : (
        <>
          <ProfileSummary draft={draft} />
          <div className="business-cards">
            {cards.map(({ section, title, icon: Icon, full }) => {
              const fields = businessFields[section];
              const filled = fields.filter(
                (field) => draft[`${section}.${field.key}` as FieldPath].trim() !== '',
              ).length;
              return (
                <section
                  key={section}
                  className={`business-card${full ? ' business-card-full' : ''}`}
                  aria-label={t(title)}
                >
                  <div className="business-section-head">
                    <span className="business-section-icon" aria-hidden="true">
                      <Icon size={18} strokeWidth={1.75} />
                    </span>
                    <h2>{t(title)}</h2>
                    <span
                      className={`business-section-count${filled === fields.length ? ' business-section-count-done' : ''}`}
                    >
                      {t('{filled} of {total}', { filled, total: fields.length })}
                    </span>
                  </div>
                  <div className="business-fields">
                    {fields.map((field) => {
                      const path = `${section}.${field.key}` as FieldPath;
                      const common = {
                        value: draft[path],
                        maxLength: field.long ? longMax : shortMax,
                        onChange: (
                          event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
                        ) => setDraft({ ...draft, [path]: event.target.value }),
                      };
                      return (
                        <div
                          key={path}
                          className={`business-field${field.long && section === 'identity' ? ' business-field-long' : ''}`}
                        >
                          <Field label={label(field.key)}>
                            {field.long ? (
                              <textarea className="input" rows={4} {...common} />
                            ) : (
                              <Input {...common} />
                            )}
                          </Field>
                          <SourceNote source={data.sources[path]} />
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
      <Dialog
        open={leaving !== null}
        onOpenChange={(next) => {
          if (!next && !saving) setLeaving(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{t('Save your changes?')}</DialogTitle>
          <DialogDescription>
            {t('Your edits to the business profile haven’t been saved yet.')}
          </DialogDescription>
          {error && <Notice>{error}</Notice>}
          <div className="dialog-actions">
            <Button variant="ghost" disabled={saving} onClick={() => setLeaving(null)}>
              {t('Keep editing')}
            </Button>
            <Button variant="secondary" disabled={saving} onClick={discardAndLeave}>
              {t('Discard')}
            </Button>
            <Button disabled={saving} onClick={() => void saveAndLeave()}>
              {saving ? t('Saving…') : t('Save and continue')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
