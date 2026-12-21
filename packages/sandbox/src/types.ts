export interface SandboxRequest {
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface SandboxResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface SandboxOptions {
  port?: number;
  healthPath?: string;
  startTimeoutMs?: number;
  maxLifetimeMs?: number;
}

export interface Sandbox {
  id: string;
  request(req: SandboxRequest): Promise<SandboxResponse>;
  logs(): Promise<string>;
  destroy(): Promise<void>;
}

export interface CleanupReport {
  containers: string[];
  networks: string[];
  images: string[];
}
