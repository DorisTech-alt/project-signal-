export default function SettingsToggle({
  checked, disabled, label, onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="settings-toggle"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="settings-toggle-track" aria-hidden="true"><span className="settings-toggle-thumb" /></span>
    </button>
  );
}
