'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { startScan } from '@/lib/api/client';
import { validateRepoUrl } from './validate-repo-url';

const STEPS = [
  { title: 'Scan', detail: 'We read your whole repository.' },
  { title: 'Exploit', detail: 'We attack a safe copy to prove each flaw.' },
  { title: 'Fix', detail: 'We prepare a pull request.' },
  { title: 'Verify', detail: 'We attack again to prove the fix works.' },
  { title: 'Report', detail: 'Score, proof and plain-language steps.' },
] as const;

export function NewScanForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [repoUrl, setRepoUrl] = React.useState(() => {
    const candidate = searchParams.get('repo') ?? '';
    // Only prefill when the shared link already points at a valid GitHub repo.
    return validateRepoUrl(candidate).valid ? candidate : '';
  });
  const [agreed, setAgreed] = React.useState(false);
  const [submitAttempted, setSubmitAttempted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const validation = validateRepoUrl(repoUrl);
  const showFieldError = (submitAttempted || repoUrl.trim().length > 0) && !validation.valid;
  const showAgreementError = submitAttempted && !agreed;
  const canSubmit = validation.valid && agreed && !submitting;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canSubmit) {
      // Pressing Enter early should explain what is still missing.
      setSubmitAttempted(true);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const scan = await startScan(validation.normalized);
      // NOTE: /scan/[id] is built by Frontend 2; the redirect works once her pull request is merged.
      router.push(`/scan/${scan.id}`);
    } catch (submitError: unknown) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not start the scan. Please try again.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text">New scan</h1>
        <p className="mt-1 text-sm text-text-muted">
          Point Agniparikshe at a public GitHub repository. We only read code.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <Card>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="repo-url" className="text-sm font-medium text-text">
                GitHub repository URL
              </label>
              <Input
                id="repo-url"
                name="repoUrl"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://github.com/owner/repo"
                value={repoUrl}
                onChange={(event) => setRepoUrl(event.target.value)}
                aria-invalid={showFieldError || undefined}
                aria-describedby="repo-url-error"
                disabled={submitting}
              />
              {showFieldError && (
                <p id="repo-url-error" role="alert" className="text-xs font-medium text-critical">
                  {validation.error}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-3 text-sm text-text">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                  disabled={submitting}
                  required
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded-[4px] border border-border accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                />
                <span>I own this repository or I have permission to test it.</span>
              </label>
              {showAgreementError && (
                <p role="alert" className="text-xs font-medium text-critical">
                  Please confirm you have permission to test this repository.
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-critical">
                {error}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full justify-center gap-2 whitespace-nowrap"
              disabled={!canSubmit}
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Starting scan...
                </>
              ) : (
                'Start scan'
              )}
            </Button>

            <p className="text-xs leading-relaxed text-text-muted">
              Attacks run only on a private sandbox copy of your code, with fake users and fake
              data. Your live site is never touched.{' '}
              <Link
                href="#"
                className="text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                Read the responsible use policy
              </Link>
              .{/* TODO: link when page exists */}
            </p>

            <p role="status" aria-live="polite" className="sr-only">
              {submitting ? 'Starting scan' : ''}
            </p>
          </form>
        </Card>

        <Card className="h-fit gap-4">
          <h2 className="text-base font-semibold tracking-tight text-text">What happens next</h2>
          <ol className="flex flex-col gap-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-tint text-xs font-semibold text-brand"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-medium text-text">{step.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-text-muted">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
