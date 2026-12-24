import { useId, useState } from 'react';
import type { Tab, TabInput } from '../api/types';

interface TabFormProps {
  tab?: Tab;
  onSave: (input: TabInput) => Promise<void>;
  onCancel: () => void;
}

export default function TabForm({ tab, onSave, onCancel }: TabFormProps) {
  const [kind, setKind] = useState<'text' | 'link'>(tab?.url ? 'link' : 'text');
  const [form, setForm] = useState({
    name: tab?.name ?? '',
    content: tab?.content ?? '',
    url: tab?.url ?? '',
    tuning: tab?.tuning ?? '',
    capo: tab?.capo?.toString() ?? '',
    notes: tab?.notes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const id = useId();

  const complete = form.name.trim() && (kind === 'text' ? form.content : form.url).trim();

  function field(name: keyof typeof form) {
    return {
      id: `${id}-${name}`,
      className: 'field-input',
      value: form[name],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [name]: e.target.value })),
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: form.name.trim(),
        content: kind === 'text' ? form.content : undefined,
        url: kind === 'link' ? form.url.trim() : undefined,
        tuning: form.tuning.trim() || undefined,
        capo: form.capo === '' ? undefined : Number(form.capo),
        notes: form.notes.trim() || undefined,
      });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="tab-form" onSubmit={handleSubmit}>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-name`}>Name</label>
        <input type="text" placeholder="e.g. Intro, Solo" required autoFocus {...field('name')} />
      </div>

      <div className="tab-form-kinds">
        <label>
          <input type="radio" name={`${id}-kind`} checked={kind === 'text'} onChange={() => setKind('text')} />
          Paste text
        </label>
        <label>
          <input type="radio" name={`${id}-kind`} checked={kind === 'link'} onChange={() => setKind('link')} />
          Link
        </label>
      </div>

      {kind === 'text' ? (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-content`}>Tab</label>
          <textarea
            rows={12}
            wrap="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            required
            {...field('content')}
            className="field-input tab-form-content"
          />
        </div>
      ) : (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-url`}>Link</label>
          <input type="url" placeholder="https://…" required {...field('url')} />
        </div>
      )}

      <div className="form-row-2">
        <div className="field">
          <label className="field-label" htmlFor={`${id}-tuning`}>Tuning</label>
          <input type="text" placeholder="e.g. Drop D" {...field('tuning')} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-capo`}>Capo</label>
          <input type="number" min="0" max="24" placeholder="Fret" {...field('capo')} />
        </div>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${id}-notes`}>Notes</label>
        <input type="text" {...field('notes')} />
      </div>

      {error && <div className="tab-form-error" role="alert">{error}</div>}

      <div className="library-form-actions">
        <button type="submit" className="submit-btn" disabled={saving || !complete}>
          {saving ? 'Saving…' : 'Save tab'}
        </button>
        <button type="button" className="library-add-toggle is-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
