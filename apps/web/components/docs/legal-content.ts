export const DRAFT_POLICY_NOTE =
  'This is a draft policy and will be updated before public launch.';

export const POLICY_UPDATED_DATE = 'Last updated: December 2026';

export const PRIVACY_SECTIONS = [
  {
    heading: 'What the website does today',
    body: 'Today, the web application uses a sample sign-in stored only in your browser under the key agni_session. It does not send your personal data, repository code, or credentials to a backend server.',
  },
  {
    heading: 'What the service will do when built (Planned)',
    body: 'Once the scanner backend is connected, Agniparikshe will read only the repositories you select and explicitly authorize, run verification inside a temporary isolated copy, delete that temporary copy after each scan finishes, and store only the resulting scan reports.',
  },
  {
    heading: 'Contact',
    body: 'Questions or privacy requests can be opened on our GitHub repository issue tracker.',
  },
] as const;

export const TERMS_SECTIONS = [
  {
    heading: 'Current status',
    body: 'Agniparikshe is an open source security project. Today the website provides public documentation and interface screens backed by sample data while the automated scanner and sandbox backend are being built.',
  },
  {
    heading: 'Allowed use',
    body: 'You may scan only repositories that you own or have explicit permission to test. You must never use Agniparikshe to probe or attack live sites or third-party systems.',
  },
  {
    heading: 'No warranty or security guarantee',
    body: 'Agniparikshe is provided as-is without warranty of any kind. Passing checks or receiving a score does not guarantee that an application is free from security vulnerabilities.',
  },
] as const;
