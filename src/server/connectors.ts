import net from 'node:net';
import tls from 'node:tls';
import amqplib from 'amqplib';
import { Kafka, logLevel } from 'kafkajs';
import { Client } from 'pg';
import type { ConnectionHealthStatus, StackConnection, StreamRecord } from '../types/pipeline.ts';
import { decryptSecret } from './auth.ts';

export interface ProbeResult {
  healthStatus: ConnectionHealthStatus;
  latencyMs: number | null;
  detail: string;
}

export interface SinkDispatchResult {
  attempted: boolean;
  ok: boolean;
  technology: 'postgresql' | 'elasticsearch' | 'kafka' | 'rabbitmq';
  detail: string;
}

const HOSTNAME_REGEX = /^[a-zA-Z0-9.-]{1,253}$/;
const SAFE_SQL_IDENT_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/;
const SAFE_INDEX_REGEX = /^[a-z0-9][a-z0-9._-]{0,120}$/i;
const SAFE_TOPIC_REGEX = /^[a-zA-Z0-9._-]{1,180}$/;

function getTrustedProbeHosts(): Set<string> {
  const raw = process.env.TRUSTED_PROBE_HOSTS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isBlockedSsrfHost(host: string): string | null {
  const normalized = host.trim().toLowerCase();
  if (!normalized || !HOSTNAME_REGEX.test(normalized)) {
    return 'Invalid hostname format.';
  }

  // Always block cloud instance metadata & link-local addresses
  if (
    normalized === 'metadata.google.internal' ||
    normalized === 'metadata' ||
    normalized.startsWith('169.254.')
  ) {
    return 'Probe blocked: cloud metadata and link-local addresses are strictly forbidden.';
  }

  // Permit explicitly allowlisted internal/VPC broker hostnames configured by the platform operator
  const trusted = getTrustedProbeHosts();
  if (trusted.has(normalized)) {
    return null;
  }

  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '0.0.0.0' ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized)
  ) {
    return 'Probe blocked: loopback and private RFC1918 addresses require explicit listing in TRUSTED_PROBE_HOSTS env var.';
  }
  return null;
}

function openStreamSocket(
  host: string,
  port: number,
  useTls: boolean,
  timeoutMs = 3500
): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error, sock?: net.Socket | tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      if (err) {
        sock?.destroy();
        reject(err);
      } else if (sock) {
        resolve(sock);
      }
    };

    const socket = useTls
      ? tls.connect({
          host,
          port,
          servername: host,
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
        })
      : net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);
    socket.once(useTls ? 'secureConnect' : 'connect', () => finish(undefined, socket));
    socket.once('timeout', () =>
      finish(new Error(`Protocol handshake timed out after ${timeoutMs}ms (${host}:${port}).`), socket)
    );
    socket.once('error', (err) => finish(err, socket));
  });
}

function buildKafkaApiVersionsV0Request(correlationId: number): Buffer {
  const clientId = 'manifold-probe';
  const clientIdBytes = Buffer.from(clientId, 'utf8');
  const bodyLen = 2 + 2 + 4 + 2 + clientIdBytes.length;
  const frame = Buffer.alloc(4 + bodyLen);
  frame.writeInt32BE(bodyLen, 0);
  frame.writeInt16BE(18, 4);
  frame.writeInt16BE(0, 6);
  frame.writeInt32BE(correlationId, 8);
  frame.writeInt16BE(clientIdBytes.length, 12);
  clientIdBytes.copy(frame, 14);
  return frame;
}

async function probeKafkaBroker(
  host: string,
  port: number,
  tlsEnabled: boolean,
  timeoutMs = 3500
): Promise<ProbeResult> {
  const start = performance.now();
  const correlationId = 0x4d414e49;
  const socket = await openStreamSocket(host, port, tlsEnabled, timeoutMs);

  try {
    const responseBuffer = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;

      const cleanup = () => {
        socket.removeAllListeners('data');
        socket.removeAllListeners('error');
        socket.removeAllListeners('timeout');
        socket.removeAllListeners('close');
      };

      socket.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        totalBytes += chunk.length;
        if (totalBytes >= 4) {
          const combined = Buffer.concat(chunks);
          const expectedFrameLen = combined.readInt32BE(0);
          if (expectedFrameLen <= 0 || expectedFrameLen > 1024 * 1024) {
            cleanup();
            reject(new Error('Remote service did not return a valid Kafka protocol frame.'));
            return;
          }
          if (combined.length >= 4 + expectedFrameLen) {
            cleanup();
            resolve(combined);
          }
        }
      });

      socket.once('timeout', () => {
        cleanup();
        reject(new Error(`Kafka ApiVersions response timed out after ${timeoutMs}ms.`));
      });
      socket.once('error', (err) => {
        cleanup();
        reject(err);
      });
      socket.once('close', () => {
        cleanup();
        reject(new Error('Kafka broker closed socket before returning ApiVersions response.'));
      });

      socket.write(buildKafkaApiVersionsV0Request(correlationId));
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const frameLen = responseBuffer.readInt32BE(0);
    const respCorrelationId = responseBuffer.readInt32BE(4);
    const errorCode = frameLen >= 6 ? responseBuffer.readInt16BE(8) : -1;
    const apiCount = frameLen >= 10 ? responseBuffer.readInt32BE(10) : 0;

    if (respCorrelationId !== correlationId) {
      return {
        healthStatus: 'DEGRADED',
        latencyMs,
        detail: `Kafka correlation mismatch at ${host}:${port} (${latencyMs}ms).`,
      };
    }

    return {
      healthStatus: errorCode === 0 ? 'CONNECTED' : 'DEGRADED',
      latencyMs,
      detail:
        errorCode === 0
          ? `Kafka ApiVersions v0 handshake succeeded (${apiCount} broker APIs advertised, ${latencyMs}ms).`
          : `Kafka broker responded with protocol error code ${errorCode} (${latencyMs}ms).`,
    };
  } finally {
    socket.destroy();
  }
}

async function probeRabbitMqBroker(
  host: string,
  port: number,
  tlsEnabled: boolean,
  timeoutMs = 3500
): Promise<ProbeResult> {
  const start = performance.now();
  const socket = await openStreamSocket(host, port, tlsEnabled, timeoutMs);

  try {
    const firstFrame = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;

      const cleanup = () => {
        socket.removeAllListeners('data');
        socket.removeAllListeners('error');
        socket.removeAllListeners('timeout');
        socket.removeAllListeners('close');
      };

      socket.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        totalBytes += chunk.length;
        if (totalBytes >= 11) {
          cleanup();
          resolve(Buffer.concat(chunks));
        }
      });

      socket.once('timeout', () => {
        cleanup();
        reject(new Error(`AMQP 0-9-1 Connection.Start timed out after ${timeoutMs}ms.`));
      });
      socket.once('error', (err) => {
        cleanup();
        reject(err);
      });
      socket.once('close', () => {
        cleanup();
        reject(new Error('RabbitMQ broker closed socket during AMQP 0-9-1 handshake.'));
      });

      socket.write(Buffer.from([0x41, 0x4d, 0x51, 0x50, 0x00, 0x00, 0x09, 0x01]));
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const frameType = firstFrame.readUInt8(0);
    const channel = firstFrame.readUInt16BE(1);
    const classId = firstFrame.readUInt16BE(7);
    const methodId = firstFrame.readUInt16BE(9);

    if (frameType === 1 && channel === 0 && classId === 10 && methodId === 10) {
      return {
        healthStatus: 'CONNECTED',
        latencyMs,
        detail: `RabbitMQ AMQP 0-9-1 Connection.Start frame verified in ${latencyMs}ms.`,
      };
    }

    return {
      healthStatus: 'DEGRADED',
      latencyMs,
      detail: `Unexpected AMQP frame (type=${frameType}, class=${classId}, method=${methodId}) from ${host}:${port}.`,
    };
  } finally {
    socket.destroy();
  }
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
    const bodyText = (await res.text()).slice(0, 4096);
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

  let secret = '';
  try {
    secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';
  } catch (err) {
    return {
      healthStatus: 'DEGRADED',
      latencyMs: null,
      detail: err instanceof Error ? err.message : 'Failed to decrypt connector secret.',
    };
  }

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
      const versionRes = await client.query<{ version: string }>('SELECT version() AS version');
      await client.end();
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const pgVer = versionRes.rows[0]?.version?.split(' on ')[0] || 'PostgreSQL';
      return {
        healthStatus: 'CONNECTED',
        latencyMs,
        detail: `${pgVer} verified in ${latencyMs}ms.`,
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
        try {
          const parsed = JSON.parse(res.bodyText) as {
            cluster_name?: string;
            status?: string;
            number_of_nodes?: number;
          };
          const clusterStatus = (parsed.status || '').toLowerCase();
          const healthStatus: ConnectionHealthStatus =
            clusterStatus === 'red' ? 'DEGRADED' : 'CONNECTED';
          return {
            healthStatus,
            latencyMs: res.latencyMs,
            detail: `Cluster "${parsed.cluster_name ?? 'elasticsearch'}" status=${parsed.status ?? 'ok'}, nodes=${parsed.number_of_nodes ?? '?'} (${res.latencyMs}ms).`,
          };
        } catch {
          return {
            healthStatus: 'CONNECTED',
            latencyMs: res.latencyMs,
            detail: `Elasticsearch HTTP ${res.status} (${res.latencyMs}ms).`,
          };
        }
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
      if (res.status >= 200 && res.status < 300) {
        try {
          const apps = JSON.parse(res.bodyText) as Array<{
            id?: string;
            name?: string;
            attempts?: Array<{ completed?: boolean }>;
          }>;
          if (Array.isArray(apps)) {
            const activeCount = apps.filter((a) =>
              a.attempts?.some((att) => att.completed === false)
            ).length;
            return {
              healthStatus: 'CONNECTED',
              latencyMs: res.latencyMs,
              detail: `Spark REST API OK: ${apps.length} app(s), ${activeCount} running (${res.latencyMs}ms).`,
            };
          }
        } catch {
          // Fall back to status summary
        }
      }
      return {
        healthStatus: res.status < 400 ? 'CONNECTED' : 'DEGRADED',
        latencyMs: res.latencyMs,
        detail: `Spark REST API responded HTTP ${res.status} in ${res.latencyMs}ms.`,
      };
    }

    if (conn.technology === 'kafka') {
      return await probeKafkaBroker(conn.host, conn.port, conn.tlsEnabled);
    }

    return await probeRabbitMqBroker(conn.host, conn.port, conn.tlsEnabled);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Connection probe failed.';
    return {
      healthStatus: 'UNREACHABLE',
      latencyMs: null,
      detail: message,
    };
  }
}

export async function dispatchToPostgresSink(
  conn: StackConnection & { secretCiphertext?: string },
  record: StreamRecord,
  tableName: string
): Promise<SinkDispatchResult> {
  if (conn.healthStatus !== 'CONNECTED') {
    return {
      attempted: false,
      ok: false,
      technology: 'postgresql',
      detail: `PostgreSQL sink "${conn.name}" is ${conn.healthStatus}; skipped external sink write.`,
    };
  }

  const ssrfReason = isBlockedSsrfHost(conn.host);
  if (ssrfReason) {
    return { attempted: false, ok: false, technology: 'postgresql', detail: ssrfReason };
  }

  const cleanTable = tableName.trim();
  if (!SAFE_SQL_IDENT_REGEX.test(cleanTable)) {
    return {
      attempted: false,
      ok: false,
      technology: 'postgresql',
      detail: `Invalid PostgreSQL sink table identifier "${cleanTable}".`,
    };
  }

  let secret = '';
  try {
    secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'postgresql',
      detail: err instanceof Error ? err.message : 'Credential decryption failed.',
    };
  }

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

  try {
    await client.connect();
    await client.query(
      `INSERT INTO ${cleanTable} (order_id, customer_id, total_amount, currency, status, event_timestamp) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        record.order_id,
        record.customer_id,
        record.total_amount,
        record.currency || 'USD',
        record.status,
        record.timestamp,
      ]
    );
    return {
      attempted: true,
      ok: true,
      technology: 'postgresql',
      detail: `Inserted ${record.order_id} into external PostgreSQL sink ${cleanTable} (${conn.host}).`,
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'postgresql',
      detail: `PostgreSQL sink write error on ${cleanTable}: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  } finally {
    await client.end().catch(() => {});
  }
}

export async function dispatchToElasticsearchSink(
  conn: StackConnection & { secretCiphertext?: string },
  record: StreamRecord,
  indexName: string
): Promise<SinkDispatchResult> {
  if (conn.healthStatus !== 'CONNECTED') {
    return {
      attempted: false,
      ok: false,
      technology: 'elasticsearch',
      detail: `Elasticsearch sink "${conn.name}" is ${conn.healthStatus}; skipped external index write.`,
    };
  }

  const ssrfReason = isBlockedSsrfHost(conn.host);
  if (ssrfReason) {
    return { attempted: false, ok: false, technology: 'elasticsearch', detail: ssrfReason };
  }

  const cleanIndex = indexName.trim();
  if (!SAFE_INDEX_REGEX.test(cleanIndex)) {
    return {
      attempted: false,
      ok: false,
      technology: 'elasticsearch',
      detail: `Invalid Elasticsearch index name "${cleanIndex}".`,
    };
  }

  let secret = '';
  try {
    secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'elasticsearch',
      detail: err instanceof Error ? err.message : 'Credential decryption failed.',
    };
  }

  const scheme = conn.tlsEnabled ? 'https' : 'http';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (secret) {
    headers.Authorization =
      conn.authMethod === 'API_KEY'
        ? `ApiKey ${secret}`
        : `Basic ${Buffer.from(`${conn.username}:${secret}`).toString('base64')}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `${scheme}://${conn.host}:${conn.port}/${encodeURIComponent(cleanIndex)}/_doc/${encodeURIComponent(record.order_id)}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify(record),
      signal: controller.signal,
    });
    if (res.ok) {
      return {
        attempted: true,
        ok: true,
        technology: 'elasticsearch',
        detail: `Indexed ${record.order_id} into Elasticsearch "${cleanIndex}" (HTTP ${res.status}).`,
      };
    }
    return {
      attempted: true,
      ok: false,
      technology: 'elasticsearch',
      detail: `Elasticsearch index "${cleanIndex}" returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'elasticsearch',
      detail: `Elasticsearch bulk/doc write failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchToKafkaSink(
  conn: StackConnection & { secretCiphertext?: string },
  record: StreamRecord,
  topicName: string
): Promise<SinkDispatchResult> {
  if (conn.healthStatus !== 'CONNECTED') {
    return {
      attempted: false,
      ok: false,
      technology: 'kafka',
      detail: `Kafka producer "${conn.name}" is ${conn.healthStatus}; skipped broker produce.`,
    };
  }

  const ssrfReason = isBlockedSsrfHost(conn.host);
  if (ssrfReason) {
    return { attempted: false, ok: false, technology: 'kafka', detail: ssrfReason };
  }

  const cleanTopic = topicName.trim();
  if (!SAFE_TOPIC_REGEX.test(cleanTopic)) {
    return {
      attempted: false,
      ok: false,
      technology: 'kafka',
      detail: `Invalid Kafka topic name "${cleanTopic}".`,
    };
  }

  let secret = '';
  try {
    secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'kafka',
      detail: err instanceof Error ? err.message : 'Credential decryption failed.',
    };
  }

  const authUpper = conn.authMethod.toUpperCase();
  const saslConfig =
    conn.username && secret
      ? authUpper.includes('512')
        ? { mechanism: 'scram-sha-512' as const, username: conn.username, password: secret }
        : authUpper.includes('256')
          ? { mechanism: 'scram-sha-256' as const, username: conn.username, password: secret }
          : { mechanism: 'plain' as const, username: conn.username, password: secret }
      : undefined;

  const kafka = new Kafka({
    clientId: 'manifold-streaming-studio',
    brokers: [`${conn.host}:${conn.port}`],
    ssl: conn.tlsEnabled
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true' }
      : false,
    sasl: saslConfig,
    connectionTimeout: 3500,
    requestTimeout: 4000,
    logLevel: logLevel.NOTHING,
  });

  const producer = kafka.producer();
  try {
    await producer.connect();
    await producer.send({
      topic: cleanTopic,
      messages: [{ key: record.order_id, value: JSON.stringify(record) }],
    });
    return {
      attempted: true,
      ok: true,
      technology: 'kafka',
      detail: `Produced ${record.order_id} to Kafka topic "${cleanTopic}" (${conn.host}:${conn.port}).`,
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'kafka',
      detail: `Kafka produce failed on "${cleanTopic}": ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  } finally {
    await producer.disconnect().catch(() => {});
  }
}

export async function dispatchToRabbitMqSink(
  conn: StackConnection & { secretCiphertext?: string },
  record: StreamRecord,
  queueName: string
): Promise<SinkDispatchResult> {
  if (conn.healthStatus !== 'CONNECTED') {
    return {
      attempted: false,
      ok: false,
      technology: 'rabbitmq',
      detail: `RabbitMQ sink "${conn.name}" is ${conn.healthStatus}; skipped AMQP publish.`,
    };
  }

  const ssrfReason = isBlockedSsrfHost(conn.host);
  if (ssrfReason) {
    return { attempted: false, ok: false, technology: 'rabbitmq', detail: ssrfReason };
  }

  const cleanQueue = queueName.trim();
  if (!SAFE_TOPIC_REGEX.test(cleanQueue)) {
    return {
      attempted: false,
      ok: false,
      technology: 'rabbitmq',
      detail: `Invalid RabbitMQ queue name "${cleanQueue}".`,
    };
  }

  let secret = '';
  try {
    secret = conn.secretCiphertext ? decryptSecret(conn.secretCiphertext) : '';
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'rabbitmq',
      detail: err instanceof Error ? err.message : 'Credential decryption failed.',
    };
  }

  const scheme = conn.tlsEnabled ? 'amqps' : 'amqp';
  const auth =
    conn.username || secret
      ? `${encodeURIComponent(conn.username)}:${encodeURIComponent(secret)}@`
      : '';
  const url = `${scheme}://${auth}${conn.host}:${conn.port}`;

  let connection: Awaited<ReturnType<typeof amqplib.connect>> | null = null;
  try {
    connection = await amqplib.connect(url, { timeout: 3500 });
    const channel = await connection.createConfirmChannel();
    await channel.assertQueue(cleanQueue, { durable: true });
    channel.sendToQueue(cleanQueue, Buffer.from(JSON.stringify(record)), {
      persistent: true,
      contentType: 'application/json',
      messageId: record.order_id,
    });
    await channel.waitForConfirms();
    await channel.close();
    return {
      attempted: true,
      ok: true,
      technology: 'rabbitmq',
      detail: `Published ${record.order_id} to RabbitMQ queue "${cleanQueue}" (${conn.host}:${conn.port}).`,
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      technology: 'rabbitmq',
      detail: `RabbitMQ publish failed on "${cleanQueue}": ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  } finally {
    if (connection) {
      await connection.close().catch(() => {});
    }
  }
}
