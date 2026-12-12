'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Flame, LogOut, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOut, type Session } from '@/lib/auth/session';
import { UserAvatar } from './user-avatar';

const NAV_LINKS = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'New scan', href: '/scan/new' },
  { label: 'Docs', href: '/docs' },
] as const;

interface AppHeaderProps {
  readonly session: Session;
}

export function AppHeader({ session }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = React.useState(false);

  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleSignOut = () => {
    signOut();
    setMenuOpen(false);
    router.push('/login');
  };

  const isActive = (href: string) =>
    href !== '#' && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-[8px] py-1 text-text transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Flame className="h-6 w-6 text-flame fill-flame/15" aria-hidden="true" />
          <span className="text-lg font-bold tracking-tight text-text">Agniparikshe</span>
        </Link>

        <nav aria-label="App navigation" className="hidden md:flex md:items-center md:gap-7">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              aria-current={isActive(link.href) ? 'page' : undefined}
              className={`rounded-[6px] px-2 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                isActive(link.href) ? 'text-text' : 'text-text-muted hover:text-text'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex md:items-center md:gap-3">
          <div className="flex items-center gap-2">
            <UserAvatar session={session} />
            <span className="text-sm font-medium text-text">{session.username}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={handleSignOut} className="gap-1.5">
            <LogOut className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            Sign out
          </Button>
        </div>

        <div className="flex md:hidden">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex cursor-pointer items-center justify-center rounded-[8px] p-2 text-text hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {menuOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-b border-border bg-background px-4 pt-3 pb-6 md:hidden">
          <div className="flex flex-col gap-2">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                aria-current={isActive(link.href) ? 'page' : undefined}
                className="rounded-[8px] px-3 py-2 text-base font-medium text-text hover:bg-background-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-col gap-3 border-t border-border pt-4">
              <div className="flex items-center gap-2">
                <UserAvatar session={session} />
                <span className="text-sm font-medium text-text">{session.username}</span>
              </div>
              <Button
                variant="secondary"
                className="w-full justify-center gap-1.5"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4 text-text-muted" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
