import { useEffect, useId, useState, type ReactNode } from 'react';
import type { SourceRef } from '../engine/types';
import { isValidIsoDate } from '../engine/validation';

const inputCls =
  'mt-1 block w-full rounded border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:border-blue-700 ' +
  'disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-700';

interface FieldShellProps {
  id: string;
  label: string;
  help?: string;
  error?: string | null;
  unit?: string;
  children: ReactNode;
}

function FieldShell({ id, label, help, error, unit, children }: FieldShellProps) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium text-slate-900">
        {label}
        {unit && <span className="ml-1 font-normal text-slate-600">({unit})</span>}
      </label>
      {children}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-sm text-slate-600">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (id: string, help?: string, error?: string | null) =>
  [help ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

// ---------------------------------------------------------------------------

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  help?: string;
  error?: string | null;
  placeholder?: string;
  disabled?: boolean;
  multiline?: boolean;
}

export function TextField({ label, value, onChange, help, error, placeholder, disabled, multiline }: TextFieldProps) {
  const id = useId();
  const common = {
    id,
    value,
    placeholder,
    disabled,
    className: inputCls,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy(id, help, error),
  };
  return (
    <FieldShell id={id} label={label} help={help} error={error}>
      {multiline ? (
        <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} type="text" onChange={(e) => onChange(e.target.value)} />
      )}
    </FieldShell>
  );
}

// ---------------------------------------------------------------------------

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  integer?: boolean;
  unit?: string;
  help?: string;
  disabled?: boolean;
  /** Extra text shown after the input, e.g. a converted value. */
  suffix?: ReactNode;
}

export function NumberField({ label, value, onChange, min, max, integer, unit, help, disabled, suffix }: NumberFieldProps) {
  const id = useId();
  const [raw, setRaw] = useState(value === null ? '' : String(value));
  const [error, setError] = useState<string | null>(null);

  // Sync when the value changes from outside (e.g. reset, load).
  useEffect(() => {
    const parsed = raw.trim() === '' ? null : Number(raw);
    if (parsed !== value) {
      setRaw(value === null ? '' : String(value));
      setError(null);
    }
    // Only react to outside changes of `value`; `raw` is local typing state.
  }, [value]);

  const handle = (text: string) => {
    setRaw(text);
    const t = text.trim();
    if (t === '') {
      setError(null);
      onChange(null);
      return;
    }
    const n = Number(t);
    let err: string | null = null;
    if (!Number.isFinite(n)) err = 'Enter a number.';
    else if (integer && !Number.isInteger(n)) err = 'Enter a whole number.';
    else if (min !== undefined && n < min) err = `Must be at least ${min}.`;
    else if (max !== undefined && n > max) err = `Must be at most ${max}.`;
    setError(err);
    // Invalid values are not passed to the engine; the field keeps the last valid value.
    if (!err) onChange(n);
  };

  return (
    <FieldShell id={id} label={label} help={help} error={error} unit={unit}>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={raw}
          disabled={disabled}
          className={inputCls + ' max-w-48'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, help, error)}
          onChange={(e) => handle(e.target.value)}
        />
        {suffix && <span className="mt-1 text-sm text-slate-700">{suffix}</span>}
      </div>
    </FieldShell>
  );
}

// ---------------------------------------------------------------------------

export interface Option<T extends string> {
  value: T;
  label: string;
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (v: T | null) => void;
  help?: string;
  disabled?: boolean;
  /** Label of the empty option; omit to disallow "not set". */
  emptyLabel?: string;
}

export function SelectField<T extends string>({ label, value, options, onChange, help, disabled, emptyLabel }: SelectFieldProps<T>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} help={help}>
      <select
        id={id}
        value={value ?? ''}
        disabled={disabled}
        className={inputCls}
        aria-describedby={describedBy(id, help)}
        onChange={(e) => onChange(e.target.value === '' ? null : (e.target.value as T))}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

// ---------------------------------------------------------------------------

interface YesNoFieldProps {
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  help?: string;
  disabled?: boolean;
}

export function YesNoField({ label, value, onChange, help, disabled }: YesNoFieldProps) {
  const name = useId();
  const opts: { v: boolean | null; l: string }[] = [
    { v: true, l: 'Yes' },
    { v: false, l: 'No' },
    { v: null, l: 'Not assessed' },
  ];
  return (
    <fieldset disabled={disabled} aria-describedby={help ? `${name}-help` : undefined}>
      <legend className="font-medium text-slate-900">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
        {opts.map((o) => (
          <label key={o.l} className="inline-flex items-center gap-2 py-1">
            <input
              type="radio"
              name={name}
              checked={value === o.v}
              onChange={() => onChange(o.v)}
              className="h-4 w-4 accent-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700"
            />
            {o.l}
          </label>
        ))}
      </div>
      {help && (
        <p id={`${name}-help`} className="mt-1 text-sm text-slate-600">
          {help}
        </p>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------

interface CheckboxFieldProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  help?: string;
}

export function CheckboxField({ label, checked, onChange, help }: CheckboxFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="inline-flex items-start gap-2">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 h-4 w-4 accent-blue-700"
          aria-describedby={help ? `${id}-help` : undefined}
        />
        <span className="font-medium">{label}</span>
      </label>
      {help && (
        <p id={`${id}-help`} className="ml-6 text-sm text-slate-600">
          {help}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface SourceFieldsProps {
  /** What the source documents, used in the labels, e.g. "gnomAD data". */
  what: string;
  value: SourceRef;
  onChange: (v: SourceRef) => void;
  disabled?: boolean;
}

export function SourceFields({ what, value, onChange, disabled }: SourceFieldsProps) {
  const id = useId();
  const dateErr = value.searchDate && !isValidIsoDate(value.searchDate) ? 'Use the format yyyy-mm-dd.' : null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="grid gap-3 rounded border border-dashed border-slate-400 bg-slate-50 p-3 sm:grid-cols-[2fr_1fr]">
      <TextField
        label={`Source for ${what}`}
        value={value.source}
        onChange={(source) => onChange({ ...value, source })}
        placeholder="Database name, PMID or URL"
        disabled={disabled}
      />
      <div>
        <label htmlFor={`${id}-date`} className="block font-medium text-slate-900">
          Search date
        </label>
        <div className="flex items-center gap-2">
          <input
            id={`${id}-date`}
            type="date"
            value={value.searchDate}
            max={today}
            disabled={disabled}
            className={inputCls}
            aria-invalid={dateErr ? true : undefined}
            onChange={(e) => onChange({ ...value, searchDate: e.target.value })}
          />
          <button
            type="button"
            disabled={disabled}
            className="mt-1 shrink-0 rounded border border-slate-400 px-2 py-2 text-sm hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-blue-700"
            onClick={() => onChange({ ...value, searchDate: today })}
            aria-label={`Set search date for ${what} to today`}
          >
            Today
          </button>
        </div>
        {dateErr && <p className="mt-1 text-sm text-red-700">{dateErr}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Greys out a group of fields that cannot apply, with the reason. */
export function NotApplicable({ when, reason, children }: { when: boolean; reason: string; children: ReactNode }) {
  if (!when) return <>{children}</>;
  return (
    <div className="rounded border border-slate-300 bg-slate-100 p-3">
      <p className="mb-2 text-sm font-medium text-slate-700">{reason}</p>
      <fieldset disabled className="opacity-60">
        {children}
      </fieldset>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-slate-300 bg-white p-4">
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}
