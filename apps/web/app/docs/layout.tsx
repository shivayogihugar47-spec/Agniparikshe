import type { Metadata } from 'next';
import * as React from 'react';
import { DocsShell } from '@/components/docs/docs-shell';

export const metadata: Metadata = {
  title: 'Documentation - Agniparikshe',
  description:
    'Learn how Agniparikshe scans repositories, proves vulnerabilities in an isolated sandbox, and scores security findings.',
};

export default function DocsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <DocsShell>{children}</DocsShell>;
}
