import { useState } from 'react';
import type { Settings } from '../../shared/api';
import { t } from '../i18n/en';
import { Sheet } from './Sheet';

const ToggleRow = ({
  label,
  checked,
  onChange,
  helper,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  helper?: string;
}) => (
  <label
    className="panel"
    style={{
      padding: '12px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px',
      cursor: 'pointer',
    }}
  >
    <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <span style={{ fontSize: '0.9375rem', fontWeight: 500 }}>{label}</span>
      {helper && (
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
          {helper}
        </span>
      )}
    </span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      style={{ width: '20px', height: '20px', accentColor: '#D9B565' }}
    />
  </label>
);

export const SettingsSheet = ({
  open,
  onClose,
  settings,
  signedIn,
  onUpdate,
  onReset,
  onOpenPractice,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  signedIn: boolean;
  onUpdate: (patch: Partial<Settings>) => void;
  onReset: () => Promise<void>;
  onOpenPractice?: (() => void) | undefined;
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  return (
    <Sheet open={open} title={t('settings.title')} onClose={onClose}>
      <ToggleRow
        label={t('settings.sound')}
        checked={settings.sound}
        onChange={(sound) => onUpdate({ sound })}
      />
      <ToggleRow
        label={t('settings.motion')}
        checked={settings.reducedMotion}
        onChange={(reducedMotion) => onUpdate({ reducedMotion })}
      />
      <ToggleRow
        label={t('settings.contrast')}
        checked={settings.highContrast}
        onChange={(highContrast) => onUpdate({ highContrast })}
      />
      {signedIn && (
        <>
          <ToggleRow
            label={t('settings.hide')}
            checked={settings.hideMe}
            onChange={(hideMe) => onUpdate({ hideMe })}
          />
          <ToggleRow
            label={t('result.beacon')}
            checked={settings.beacon}
            helper={t('result.beaconHelp')}
            onChange={(beacon) => onUpdate({ beacon })}
          />
        </>
      )}

      <div
        className="panel"
        style={{
          padding: '12px',
          fontSize: '0.8125rem',
          lineHeight: 1.45,
          color: 'var(--muted)',
        }}
      >
        <strong style={{ color: 'var(--paper-50)' }}>What we store: </strong>
        {t('settings.store')}
      </div>

      {signedIn && onOpenPractice && (
        <button
          type="button"
          className="brass-btn secondary sm"
          onClick={() => {
            onClose();
            onOpenPractice();
          }}
        >
          {t('result.practice')}
        </button>
      )}

      {resetError && <div className="plaque danger">{resetError}</div>}

      {signedIn && !confirmReset && (
        <button
          type="button"
          className="brass-btn ghost sm"
          onClick={() => {
            setResetError(null);
            setConfirmReset(true);
          }}
        >
          {t('settings.reset')}
        </button>
      )}

      {signedIn && confirmReset && (
        <div
          className="plaque danger"
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          <div>{t('settings.resetConfirm')}</div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="brass-btn danger sm"
              disabled={resetting}
              onClick={() => {
                setResetting(true);
                setResetError(null);
                void onReset()
                  .then(() => {
                    setConfirmReset(false);
                  })
                  .catch((err: unknown) => {
                    setResetError(
                      err instanceof Error ? err.message : t('error.retry')
                    );
                  })
                  .finally(() => {
                    setResetting(false);
                  });
              }}
            >
              {resetting ? 'Deleting…' : t('settings.resetAction')}
            </button>
            <button
              type="button"
              className="brass-btn ghost sm"
              onClick={() => setConfirmReset(false)}
            >
              {t('settings.cancel')}
            </button>
          </div>
        </div>
      )}

      <div
        className="mono-label"
        style={{ color: 'var(--muted)', textAlign: 'center', paddingTop: '4px' }}
      >
        TRAPDOOR v0.1.0 · Devvit Web
      </div>
    </Sheet>
  );
};
