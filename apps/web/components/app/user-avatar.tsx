import type { Session } from '@/lib/auth/session';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

/** Shows the user's avatar image when available, otherwise their initials. */
export function UserAvatar({ session }: { readonly session: Session }) {
  if (session.avatarUrl) {
    return (
      <span
        role="img"
        aria-label={`${session.name} avatar`}
        className="h-8 w-8 rounded-full border border-border bg-background-soft bg-cover bg-center"
        style={{ backgroundImage: `url(${session.avatarUrl})` }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-brand-tint text-xs font-semibold text-brand"
    >
      {getInitials(session.name)}
    </span>
  );
}
