import net from 'node:net';
import { Client } from 'pg';
import type { ConnectionHealthStatus, StackConnection } from '../types/pipeline.ts';
import { decryptSecret } from './auth.ts';

export interface ProbeResult {
  healthStatus: ConnectionHealthStatus;
  latencyMs: number | null;
  detail: string;
}

const HOSTNAME_REGEX = /^[a-zA-Z0-9.-]{1,253}$/;

function isBlockedSsrfHost(host: string): string | null {
  const normalized = host.trim().toLowerCase();
  if (!normalized || !HOSTNAME_REGEX.test(normalized)) {
    return 'Invalid hostname format.';
  }
  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '0.0.0.0' ||
    normalized === 'metadata.google.internal' ||
    normalized.startsWith('169.254.') ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized)
  ) {
    return 'Probe blocked: loopback, private RFC1918, and cloud metadata addresses are restricted by SSRF policy unless configured via server env.';
  }
  return null;
}

function probeTcpSocket(host: string, port: number, timeoutMs = 3000): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const socket = net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      const rtt = Math.max(1, Math.round(performance.now() - start));
      socket.destroy();
      resolve(rtt);
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error(`TCP connection timed out after ${timeoutMs}ms (${host}:${port}).`));
    });
    socket.on('error', (err) => {
      socket.destroy();
      reject(err);
    });
  });
}

async function probeHttpEndpoint(
  urlStr: string,
  headers: Record<string, string>,
  timeoutMs = 3500
): Promise<{ latencyMs: number; status: number; bodyText: string }> {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https protocols are permitted.');
  }
  const ssrfReason = isBlockedSsrfHost(parsed.hostname);
  if (ssrfReason) {
    throw new Error(ssrfReason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const bodyText = (await res.text()).slice(0, 240);
    return { latencyMs, status: res.status, bodyText };
  } finally {
    clearTimeout(timer);
  }
}

export async function testStackConnection(
  conn: StackConnection & { secretCiphertext?: string }
): Promise<ProbeResult> {
  if (!conn.host || !HOSTNAME_REGEX.test(conn.host)) {
    return {
      healthStatus: 'UNCONFIGURED',
      latencyMs: null,
      detail: 'Missing or invalid host name.',
    };
  }
  if (!Number.isInteger(conn.port) || conn.port < 1 || conn.port > 65535) {
    return {
      healthStatus: 'UNCONFIGURED',
      latencyMs: null,
      detail: 'Port must be between 1 and 65535.',
    };
  }

  const ssrfReason = isBlockedSsrfHost(conn.host);
  if (ssrfReason) {
    return {
      healthStatus: 'UNREACHABLE',
      latencyMs: null,
      detail: ssrfReason,
    };
  }

  const secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';

  try {
    if (conn.technology === 'postgresql') {
      const start = performance.now();
      const client = new Client({
        host: conn.host,
        port: conn.port,
        user: conn.username || undefined,
        password: secret || undefined,
        database: conn.databaseOrTopic || 'postgres',
        ssl: conn.tlsEnabled
          ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true' }
          : false,
        connectionTimeoutMillis: 3500,
      });
      await client.connect();
      await client.query('SELECT 1');
      await client.end();
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        healthStatus: 'CONNECTED',
        latencyMs,
        detail: `PostgreSQL handshake + SELECT 1 succeeded in ${latencyMs}ms.`,
      };
    }

    if (conn.technology === 'elasticsearch') {
      const scheme = conn.tlsEnabled ? 'https' : 'http';
      const headers: Record<string, string> = {};
      if (secret) {
        headers.Authorization =
          conn.authMethod === 'API_KEY'
            ? `ApiKey ${secret}`
            : `Basic ${Buffer.from(`${conn.username}:${secret}`).toString('base64')}`;
      }
      const res = await probeHttpEndpoint(
        `${scheme}://${conn.host}:${conn.port}/_cluster/health`,
        headers
      );
      if (res.status >= 200 && res.status < 300) {
        return {
          healthStatus: 'CONNECTED',
          latencyMs: res.latencyMs,
          detail: `Elasticsearch HTTP ${res.status} (${res.latencyMs}ms).`,
        };
      }
      return {
        healthStatus: 'DEGRADED',
        latencyMs: res.latencyMs,
        detail: `Elasticsearch returned HTTP ${res.status}.`,
      };
    }

    if (conn.technology === 'spark') {
      const scheme = conn.tlsEnabled ? 'https' : 'http';
      const headers: Record<string, string> = {};
      if (secret) {
        headers.Authorization = `Bearer ${secret}`;
      }
      const res = await probeHttpEndpoint(
        `${scheme}://${conn.host}:${conn.port}/api/v1/applications`,
        headers
      );
      return {
        healthStatus: res.status < 400 ? 'CONNECTED' : 'DEGRADED',
        latencyMs: res.latencyMs,
        detail: `Spark REST API responded HTTP ${res.status} in ${res.latencyMs}ms.`,
      };
    }

    // Kafka or RabbitMQ TCP socket probe
    const latencyMs = await probeTcpSocket(conn.host, conn.port);
    return {
      healthStatus: 'CONNECTED',
      latencyMs,
      detail: `${conn.technology.toUpperCase()} TCP socket reachable at ${conn.host}:${conn.port} (${latencyMs}ms).`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Connection probe failed.';
    return {
      healthStatus: 'UNREACHABLE',
      latencyMs: null,
      detail: message,
    };
  }
}
