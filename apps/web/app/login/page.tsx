'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flame, GitPullRequest, Lock, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@agniparikshe/ui';
import { GithubIcon } from '@/components/app/github-icon';
import { signIn } from '@/lib/auth/session';
import { useSession } from '@/lib/auth/use-session';

/** Only allow internal, single-slash paths so a crafted "next" cannot redirect off-site. */
function getSafeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes(':')) {
    return '/dashboard';
  }
  return raw;
}

function getAuthErrorMessage(code: string | null): string | null {
  if (!code) {
    return null;
  }
  switch (code) {
    case 'AccessDenied':
      return 'GitHub sign-in was cancelled or access was denied.';
    case 'Configuration':
      return 'Sign-in is not configured on this server. Ask the team to add the GitHub OAuth settings.';
    case 'OAuthSignin':
    case 'OAuthCallback':
    case 'OAuthCreateAccount':
    case 'Callback':
      return 'Could not complete GitHub sign-in. Please try again.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}

const REASSURANCE = [
  {
    Icon: GitPullRequest,
    text: 'We ask to read your repositories and open pull requests.',
  },
  {
    Icon: ShieldCheck,
    text: 'We never change your code without a pull request you approve.',
  },
  {
    Icon: Lock,
    text: 'Attacks run only on a safe sandbox copy, never on your live site.',
  },
] as const;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, ready } = useSession();
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [signingIn, setSigningIn] = React.useState(false);

  const safeNext = getSafeNext(searchParams.get('next'));
  const authError = getAuthErrorMessage(searchParams.get('error'));

  // If a session already exists, skip the sign-in screen.
  React.useEffect(() => {
    if (ready && session) {
      router.replace(safeNext);
    }
  }, [ready, session, router, safeNext]);

  React.useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { configured: false }))
      .then((data: { configured?: boolean }) => {
        if (!cancelled) {
          setConfigured(Boolean(data?.configured));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setConfigured(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignIn = async () => {
    if (configured === false || signingIn) {
      return;
    }
    setSigningIn(true);
    try {
      await signIn(safeNext);
    } catch {
      setSigningIn(false);
    }
  };

  const isNotConfigured = configured === false;

  return (
    <div className="w-full max-w-[420px]">
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-tint">
            <Flame className="h-6 w-6 text-flame fill-flame/15" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-text">
            Sign in to Agniparikshe
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            Scan your AI-built app, see proof of every flaw, and get a fix you can review.
          </p>
        </div>

        {isNotConfigured && (
          <div
            role="alert"
            className="mt-5 rounded-[8px] border border-border bg-background-soft px-3.5 py-2.5 text-sm text-text-muted"
          >
            Sign-in is not configured on this server. Ask the team to add the GitHub OAuth settings.
          </div>
        )}

        {!isNotConfigured && authError && (
          <div
            role="alert"
            className="mt-5 rounded-[8px] border border-border bg-background-soft px-3.5 py-2.5 text-sm text-text"
          >
            {authError}
          </div>
        )}

        <Button
          size="lg"
          className="mt-6 w-full justify-center gap-2"
          onClick={handleSignIn}
          disabled={isNotConfigured || configured === null || signingIn}
        >
          <GithubIcon className="h-5 w-5" />
          {signingIn ? 'Redirecting to GitHub...' : 'Continue with GitHub'}
        </Button>

        <ul className="mt-6 space-y-3">
          {REASSURANCE.map(({ Icon, text }) => (
            <li key={text} className="flex items-start gap-2.5 text-sm text-text-muted">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </Card>

      <p className="mt-4 text-center text-xs leading-relaxed text-text-muted">
        By continuing you agree to the{' '}
        <Link
          href="#"
          className="text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Terms
        </Link>{' '}
        and the{' '}
        <Link
          href="#"
          className="text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Responsible use policy
        </Link>
        .{/* TODO: link when page exists */}
      </p>

      <div className="mt-6 text-center">
        <Link
          href="/"
          className="rounded-[6px] px-1 py-0.5 text-sm font-medium text-text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

function LoginSkeleton() {
  return (
    <div className="w-full max-w-[420px]">
      <Card className="items-center p-6 sm:p-8">
        <Skeleton className="h-12 w-12 rounded-full" aria-label="Loading sign in" />
        <Skeleton className="mt-4 h-6 w-56" aria-label="Loading sign in" />
        <Skeleton className="mt-6 h-11 w-full rounded-[8px]" aria-label="Loading sign in" />
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background-soft px-4 py-12">
      {/* useSearchParams must be inside a Suspense boundary for production builds. */}
      <React.Suspense fallback={<LoginSkeleton />}>
        <LoginForm />
      </React.Suspense>
    </main>
  );
}
