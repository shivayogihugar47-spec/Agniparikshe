interface StatusPillProps {
  label: 'Available' | 'Available now' | 'Planned';
}

export function StatusPill({ label }: StatusPillProps) {
  const isAvailable = label === 'Available' || label === 'Available now';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isAvailable
          ? 'border-success/30 bg-success-tint text-success'
          : 'border-brand/25 bg-brand-tint text-brand'
      }`}
    >
      {label}
    </span>
  );
}
