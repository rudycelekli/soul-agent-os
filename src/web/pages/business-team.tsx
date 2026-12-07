import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Sparkles,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Loading,
  Notice,
  Switch,
} from '../components/ui';
import { api, ApiError, errorMessage } from '../lib/api';
import { t } from '../lib/i18n';
import {
  approvalCategories,
  approvalCategoryLabels,
  internationalNumber,
  personRoleHints,
  personRoleLabels,
  personRoles,
  type ApprovalCategory,
  type Person,
  type PersonData,
  type PersonRole,
  whatsappNumberHint,
} from '../../shared/business-people';
import './business-team.css';

type Draft = Omit<PersonData, 'kind' | 'tags'> & { tags: string };

const blank: Draft = {
  name: '',
  jobTitle: '',
  role: 'none',
  approves: [],
  phone: '',
  whatsapp: '',
  telegram: '',
  email: '',
  chatAccess: false,
  tags: '',
  notes: '',
};

const askText =
  'Help me set up my team in Business: ask me who works with me, their job title, their role in Soul and what each one approves, then propose each person for my approval.';

const approves = (role: PersonRole) => role === 'owner' || role === 'approver';

function toDraft(person: Person): Draft {
  return {
    name: person.name,
    jobTitle: person.jobTitle,
    role: person.role,
    approves: person.approves,
    phone: person.phone,
    whatsapp: person.whatsapp,
    telegram: person.telegram,
    email: person.email,
    chatAccess: person.chatAccess,
    tags: person.tags.join(', '),
    notes: person.notes,
  };
}

function toPerson(draft: Draft) {
  return {
    kind: 'member',
    ...draft,
    approves: approves(draft.role) ? draft.approves : [],
    chatAccess:
      draft.role !== 'none' && Boolean(draft.whatsapp.trim() || draft.telegram.trim())
        ? draft.chatAccess
        : false,
    tags: [
      ...new Set(
        draft.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ],
  };
}

const missingCountryCode = (whatsapp: string) =>
  Boolean(whatsapp.trim()) && internationalNumber(whatsapp) === undefined;

const avatarTones = 6;

function tone(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % avatarTones;
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    (words[0]?.charAt(0) ?? '') + (words.length > 1 ? words.at(-1)!.charAt(0) : '')
  ).toUpperCase();
}

function PersonCard({ person, onEdit }: { person: Person; onEdit(): void }) {
  const channels: { key: string; icon: LucideIcon; label: string; text: string }[] = [
    person.whatsapp && {
      key: 'whatsapp',
      icon: MessageCircle,
      label: t('WhatsApp'),
      text: person.whatsapp,
    },
    person.telegram && { key: 'telegram', icon: Send, label: t('Telegram'), text: person.telegram },
    person.email && { key: 'email', icon: Mail, label: t('Email'), text: person.email },
    person.phone &&
      !person.whatsapp && { key: 'phone', icon: Phone, label: t('Phone'), text: person.phone },
  ].filter((channel) => !!channel);
  return (
    <li className={`business-person business-person-${person.role}`}>
      <div className="business-person-head">
        <span
          className={`business-person-avatar business-person-tone-${tone(person.name)}`}
          aria-hidden="true"
        >
          {initials(person.name)}
        </span>
        <div className="business-person-title">
          <strong>{person.name}</strong>
          {person.jobTitle && <span>{person.jobTitle}</span>}
        </div>
        <span className={`business-person-role business-person-role-${person.role}`}>
          {t(personRoleLabels[person.role])}
        </span>
      </div>
      {person.approves.length > 0 && (
        <div className="business-person-approves-list">
          <span className="business-person-label">{t('Approves')}</span>
          <ul>
            {person.approves.map((category) => (
              <li key={category}>{t(approvalCategoryLabels[category])}</li>
            ))}
          </ul>
        </div>
      )}
      {channels.length > 0 && (
        <ul className="business-person-channels">
          {channels.map(({ key, icon: Icon, label, text }) => (
            <li key={key}>
              <Icon size={15} strokeWidth={1.75} aria-label={label} role="img" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}
      {person.chatAccess && missingCountryCode(person.whatsapp) && (
        <p className="business-person-warning">
          {t('Soul won’t recognize this WhatsApp number until it has the country code.')}
        </p>
      )}
      {person.chatAccess && (
        <p className="business-person-chat">
          <span aria-hidden="true" />
          {t('Can talk to Soul in groups once team mode is on')}
        </p>
      )}
      <div className="business-person-actions">
        {person.addedBy === 'agent' && (
          <span className="business-person-agent">
            <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
            {t('Added by Soul')}
          </span>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('Edit {name}', { name: person.name })}
          onClick={onEdit}
        >
          <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
          {t('Edit')}
        </Button>
      </div>
    </li>
  );
}

export function BusinessTeam({ active, onAsk }: { active: boolean; onAsk(text: string): void }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api<{ people: Person[] }>('/api/business-people?kind=member');
      if (!mounted.current) return;
      setPeople(next.people);
      setLoadError('');
    } catch (failure) {
      if (mounted.current) setLoadError(errorMessage(failure));
    }
  }, []);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  function open(person: Person | 'new') {
    setEditing(person);
    setDraft(person === 'new' ? blank : toDraft(person));
    setError('');
  }

  async function submit(work: () => Promise<unknown>) {
    setSaving(true);
    setError('');
    try {
      await work();
      await load();
      if (mounted.current) setEditing(null);
    } catch (failure) {
      if (!mounted.current) return;
      setError(
        failure instanceof ApiError && failure.status === 409
          ? t('Someone changed this person. Close and open it again to see the latest version.')
          : errorMessage(failure),
      );
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  const save = () =>
    submit(() =>
      editing === 'new'
        ? api('/api/business-people', {
            method: 'POST',
            body: JSON.stringify({ person: toPerson(draft) }),
          })
        : api(`/api/business-people/${editing!.id}`, {
            method: 'PUT',
            body: JSON.stringify({ person: toPerson(draft), revision: editing!.revision }),
          }),
    );

  const remove = () =>
    submit(() =>
      api(
        `/api/business-people/${(editing as Person).id}?revision=${(editing as Person).revision}`,
        { method: 'DELETE' },
      ),
    );

  const set = <Key extends keyof Draft>(key: Key, value: Draft[Key]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const toggle = (category: ApprovalCategory, on: boolean) =>
    set(
      'approves',
      on
        ? approvalCategories.filter((item) => item === category || draft.approves.includes(item))
        : draft.approves.filter((item) => item !== category),
    );

  const reachable = Boolean(draft.whatsapp.trim() || draft.telegram.trim());

  return (
    <div className="business-team">
      <div className="business-profile-actions secondary-heading-actions">
        <Button type="button" variant="outline" onClick={() => onAsk(askText)}>
          {t('Ask Soul to set up the team')}
        </Button>
        <Button type="button" disabled={!people} onClick={() => open('new')}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('Add person')}
        </Button>
      </div>
      {loadError && (
        <>
          <Notice>{loadError}</Notice>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            {t('Retry')}
          </Button>
        </>
      )}
      {!people ? (
        !loadError && <Loading />
      ) : people.length === 0 ? (
        <section className="business-card">
          <p className="business-widget-empty">
            {t(
              'Add the people who work in your business, with their job title and what they can approve. They don’t need to use Soul.',
            )}
          </p>
        </section>
      ) : (
        <ul className="business-people">
          {people.map((person) => (
            <PersonCard key={person.id} person={person} onEdit={() => open(person)} />
          ))}
        </ul>
      )}
      <Dialog
        open={editing !== null}
        onOpenChange={(next) => {
          if (!next && !saving) setEditing(null);
        }}
      >
        <DialogContent className="business-person-dialog">
          <DialogTitle>{editing === 'new' ? t('Add person') : t('Edit person')}</DialogTitle>
          <DialogDescription>
            {t('Roles and permissions decide what each person can ask Soul and approve.')}
          </DialogDescription>
          <form
            className="business-person-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.name.trim()) void save();
            }}
          >
            <div className="business-person-grid">
              <Field label={t('Name')}>
                <Input
                  value={draft.name}
                  maxLength={120}
                  required
                  onChange={(event) => set('name', event.target.value)}
                />
              </Field>
              <Field label={t('Job title')}>
                <Input
                  value={draft.jobTitle}
                  maxLength={120}
                  onChange={(event) => set('jobTitle', event.target.value)}
                />
              </Field>
            </div>
            <Field label={t('Role in Soul')} hint={t(personRoleHints[draft.role])}>
              <select
                className="input"
                value={draft.role}
                onChange={(event) => set('role', event.target.value as PersonRole)}
              >
                {personRoles.map((role) => (
                  <option key={role} value={role}>
                    {t(personRoleLabels[role])}
                  </option>
                ))}
              </select>
            </Field>
            {approves(draft.role) && (
              <fieldset className="business-person-approves">
                <legend className="field-label">{t('Approves')}</legend>
                {approvalCategories.map((category) => (
                  <label key={category}>
                    <Checkbox
                      checked={draft.approves.includes(category)}
                      onChange={(event) => toggle(category, event.target.checked)}
                    />
                    {t(approvalCategoryLabels[category])}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="business-person-grid">
              <Field label={t('WhatsApp')} hint={t(whatsappNumberHint)}>
                <Input
                  value={draft.whatsapp}
                  aria-invalid={missingCountryCode(draft.whatsapp) || undefined}
                  maxLength={40}
                  inputMode="tel"
                  placeholder="+56 9 1234 5678"
                  onChange={(event) => set('whatsapp', event.target.value)}
                />
              </Field>
              <Field label={t('Telegram')}>
                <Input
                  value={draft.telegram}
                  maxLength={64}
                  placeholder="@usuario"
                  onChange={(event) => set('telegram', event.target.value)}
                />
              </Field>
              <Field label={t('Phone')}>
                <Input
                  value={draft.phone}
                  maxLength={40}
                  inputMode="tel"
                  onChange={(event) => set('phone', event.target.value)}
                />
              </Field>
              <Field label={t('Email')}>
                <Input
                  type="email"
                  value={draft.email}
                  maxLength={200}
                  onChange={(event) => set('email', event.target.value)}
                />
              </Field>
            </div>
            <div className="business-person-switch">
              <Switch
                checked={draft.chatAccess && draft.role !== 'none' && reachable}
                disabled={draft.role === 'none' || !reachable}
                aria-label={t('Can talk to Soul in groups')}
                onCheckedChange={(checked) => set('chatAccess', checked)}
              />
              <div>
                <span>{t('Can talk to Soul in groups')}</span>
                <span className="field-hint">
                  {draft.role === 'none'
                    ? t('Give this person a role in Soul first.')
                    : !reachable
                      ? t('Add their WhatsApp or Telegram first.')
                      : t('Takes effect once team mode is on. Until then, Soul only answers you.')}
                </span>
              </div>
            </div>
            <Field
              label={t('Tags')}
              hint={t('Separate them with commas, such as kitchen, morning shift.')}
            >
              <Input
                value={draft.tags}
                maxLength={400}
                onChange={(event) => set('tags', event.target.value)}
              />
            </Field>
            <Field label={t('Notes')}>
              <textarea
                className="input"
                rows={3}
                maxLength={2000}
                value={draft.notes}
                onChange={(event) => set('notes', event.target.value)}
              />
            </Field>
            {error && <Notice>{error}</Notice>}
            <div className="dialog-actions">
              {editing !== 'new' && (
                <Button
                  type="button"
                  variant="ghost"
                  className="business-person-remove"
                  disabled={saving}
                  onClick={() => void remove()}
                >
                  {t('Remove from team')}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setEditing(null)}
              >
                {t('Cancel')}
              </Button>
              <Button
                type="submit"
                disabled={saving || !draft.name.trim() || missingCountryCode(draft.whatsapp)}
              >
                {saving ? t('Saving…') : t('Save')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
