import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Database,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type {
  AuthUser,
  DatabaseEngineStatus,
  StackConnection,
  StackTechnology,
} from '../types/pipeline';
import { TechProductLogo } from './NodeIcon';

interface ConnectionsPageProps {
  currentUser: AuthUser;
  connections: StackConnection[];
  dbStatus: DatabaseEngineStatus | null;
  onConnectionsUpdated: (next: StackConnection[]) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
  onBackToStudio: () => void;
}

const TECH_DEFAULTS: Record<
  StackTechnology,
  { port: number; protocol: string; authMethod: string; resourcePlaceholder: string; label: string }
> = {
  kafka: {
    port: 9092,
    protocol: 'SASL_SSL',
    authMethod: 'SCRAM-SHA-512',
    resourcePlaceholder: 'orders.ecom.prod',
    label: 'Apache Kafka',
  },
  rabbitmq: {
    port: 5672,
    protocol: 'AMQPS',
    authMethod: 'AMQP_PLAIN',
    resourcePlaceholder: 'partner_order_events',
    label: 'RabbitMQ',
  },
  spark: {
    port: 6066,
    protocol: 'HTTPS',
    authMethod: 'BEARER_TOKEN',
    resourcePlaceholder: 'k8s-spark-cluster-02',
    label: 'Apache Spark',
  },
  elasticsearch: {
    port: 9200,
    protocol: 'HTTPS',
    authMethod: 'API_KEY',
    resourcePlaceholder: 'order-analytics-v2',
    label: 'Elasticsearch',
  },
  postgresql: {
    port: 5432,
    protocol: 'POSTGRES',
    authMethod: 'SCRAM-SHA-256',
    resourcePlaceholder: 'public.orders_summary',
    label: 'PostgreSQL',
  },
};

export const ConnectionsPage: React.FC<ConnectionsPageProps> = ({
  currentUser,
  connections,
  dbStatus,
  onConnectionsUpdated,
  onNotify,
  onBackToStudio,
}) => {
  const [techFilter, setTechFilter] = useState<'ALL' | StackTechnology>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [editingConnId, setEditingConnId] = useState<string | undefined>(undefined);
  const [connTech, setConnTech] = useState<StackTechnology>('kafka');
  const [connEnv, setConnEnv] = useState('Production');
  const [connName, setConnName] = useState('');
  const [connHost, setConnHost] = useState('');
  const [connPort, setConnPort] = useState(9092);
  const [connProtocol, setConnProtocol] = useState('SASL_SSL');
  const [connResource, setConnResource] = useState('');
  const [connAuthMethod, setConnAuthMethod] = useState('SCRAM-SHA-512');
  const [connUsername, setConnUsername] = useState('');
  const [connSecret, setConnSecret] = useState('');
  const [connTls, setConnTls] = useState(true);

  const canManageConns = currentUser.permissions.includes('connections:manage');
  const canTestConns = currentUser.permissions.includes('connections:test');

  const filteredConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return connections.filter((conn) => {
      if (techFilter !== 'ALL' && conn.technology !== techFilter) return false;
      if (!q) return true;
      return (
        conn.name.toLowerCase().includes(q) ||
        conn.host.toLowerCase().includes(q) ||
        conn.databaseOrTopic.toLowerCase().includes(q) ||
        conn.environment.toLowerCase().includes(q)
      );
    });
  }, [connections, techFilter, searchQuery]);

  const counts = useMemo(() => {
    const connected = connections.filter((c) => c.healthStatus === 'CONNECTED').length;
    const unreachable = connections.filter((c) => c.healthStatus === 'UNREACHABLE').length;
    return {
      total: connections.length,
      connected,
      unreachable,
    };
  }, [connections]);

  const resetForm = () => {
    setEditingConnId(undefined);
    setConnName('');
    setConnHost('');
    setConnResource('');
    setConnUsername('');
    setConnSecret('');
  };

  const startEditConnection = (c: StackConnection) => {
    setEditingConnId(c.id);
    setConnTech(c.technology);
    setConnEnv(c.environment || 'Production');
    setConnName(c.name);
    setConnHost(c.host);
    setConnPort(c.port);
    setConnProtocol(c.protocol);
    setConnResource(c.databaseOrTopic);
    setConnAuthMethod(c.authMethod);
    setConnUsername(c.username);
    setConnSecret('');
    setConnTls(c.tlsEnabled);
  };

  const handleTechChange = (tech: StackTechnology) => {
    setConnTech(tech);
    const d = TECH_DEFAULTS[tech];
    setConnPort(d.port);
    setConnProtocol(d.protocol);
    setConnAuthMethod(d.authMethod);
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSaving(true);
    try {
      await apiClient.saveConnection({
        id: editingConnId,
        name: connName,
        technology: connTech,
        environment: connEnv,
        host: connHost,
        port: Number(connPort),
        protocol: connProtocol,
        databaseOrTopic: connResource,
        authMethod: connAuthMethod,
        username: connUsername,
        secret: connSecret || undefined,
        tlsEnabled: connTls,
      });
      const refreshed = await apiClient.listConnections();
      onConnectionsUpdated(refreshed.connections);
      resetForm();
      onNotify('Saved stack connection configuration.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProbe = async (id: string) => {
    setTestingId(id);
    setErrorBanner(null);
    try {
      const res = await apiClient.testConnection(id);
      const next = connections.map((c) => (c.id === id ? res.connection : c));
      onConnectionsUpdated(next);
      onNotify(
        `Probe ${res.probe.healthStatus}: ${res.probe.detail}`,
        res.probe.healthStatus === 'CONNECTED' ? 'success' : 'info'
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Probe failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteConn = async (id: string) => {
    setErrorBanner(null);
    try {
      await apiClient.deleteConnection(id);
      onConnectionsUpdated(connections.filter((c) => c.id !== id));
      if (editingConnId === id) resetForm();
      onNotify('Deleted stack connection.', 'info');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete connection.');
    }
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAFAFA]">
      {/* Page Header */}
      <div className="shrink-0 border-b border-[#E0E0E0] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1F]">
              Stack Connections
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#5C5C5C]">
              <span>
                <strong className="font-semibold text-[#1F1F1F] tabular-nums">{counts.total}</strong>{' '}
                configured
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>
                <strong className="font-semibold text-[#15803D] tabular-nums">
                  {counts.connected}
                </strong>{' '}
                connected
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>
                <strong className="font-semibold text-[#DC2626] tabular-nums">
                  {counts.unreachable}
                </strong>{' '}
                unreachable
              </span>
              {dbStatus && (
                <>
                  <span className="text-[#CBC6DA]">·</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px]">
                    <Database size={12} className="text-[#6B4CE6]" />
                    {dbStatus.engine === 'postgresql'
                      ? `${dbStatus.host}:${dbStatus.port}/${dbStatus.database}`
                      : 'Local store'}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Back to Studio</span>
          </button>
        </div>

        {/* Filter Tabs & Search */}
        <div className="mx-auto mt-4 flex max-w-[1320px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'ALL', label: 'All Stacks' },
                { id: 'kafka', label: 'Kafka' },
                { id: 'rabbitmq', label: 'RabbitMQ' },
                { id: 'spark', label: 'Spark' },
                { id: 'elasticsearch', label: 'Elasticsearch' },
                { id: 'postgresql', label: 'PostgreSQL' },
              ] as { id: 'ALL' | StackTechnology; label: string }[]
            ).map((item) => {
              const active = techFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTechFilter(item.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#C9BFE8] bg-[#F5F3FA] text-[#4A2FC5]'
                      : 'border-transparent text-[#5C5C5C] hover:border-[#E2DFEC] hover:bg-white hover:text-[#1F1F1F]'
                  }`}
                >
                  {item.id !== 'ALL' && <TechProductLogo technology={item.id} size={13} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter connections..."
              aria-label="Filter stack connections"
              className="h-8 w-full rounded-[4px] border border-[#D8D4E4] bg-white pr-8 pl-2.5 text-[12px] text-[#1F1F1F] placeholder-[#8A8894] focus:border-[#6B4CE6] focus:outline-none"
            />
            <Search
              size={13}
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[#767676]"
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1320px]">
          {errorBanner && (
            <div className="mb-4 rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#DC2626]">
              {errorBanner}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Connection List */}
            <div className="space-y-3 lg:col-span-7 xl:col-span-8">
              {filteredConnections.length === 0 ? (
                <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-10 text-center">
                  <div className="text-[13.5px] font-semibold text-[#1F1F1F]">
                    No connections match this filter
                  </div>
                  <div className="mt-1 text-[12px] text-[#66617B]">
                    Adjust your technology filter or create a new endpoint on the right.
                  </div>
                </div>
              ) : (
                filteredConnections.map((conn) => (
                  <div
                    key={conn.id}
                    className={`rounded-[6px] border bg-white p-4 transition-colors ${
                      editingConnId === conn.id
                        ? 'border-[#6B4CE6] ring-1 ring-[#6B4CE6]/20'
                        : 'border-[#DCD9E6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#E2DFEC] bg-white">
                            <TechProductLogo technology={conn.technology} size={16} />
                          </span>
                          <span className="font-mono text-[11px] font-semibold uppercase text-[#4A2FC5]">
                            {conn.technology}
                          </span>
                          <span className="text-[#CBC6DA]">·</span>
                          <span className="text-[13.5px] font-semibold text-[#1F1F1F]">
                            {conn.name}
                          </span>
                          <span className="text-[#CBC6DA]">·</span>
                          <span className="text-[11.5px] text-[#5C5C5C]">
                            {conn.environment}
                          </span>
                        </div>
                        <div className="mt-1.5 font-mono text-[11.5px] text-[#5C5C5C]">
                          {conn.protocol}://{conn.host}:{conn.port} · {conn.databaseOrTopic}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-[11px]">
                        <span
                          className={`rounded-[4px] px-2 py-0.5 font-mono font-semibold ${
                            conn.healthStatus === 'CONNECTED'
                              ? 'bg-[#ECFDF5] text-[#15803D]'
                              : conn.healthStatus === 'UNREACHABLE'
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {conn.healthStatus}
                          {conn.lastLatencyMs ? ` (${conn.lastLatencyMs}ms)` : ''}
                        </span>
                      </div>
                    </div>

                    {conn.lastError && (
                      <div className="mt-2.5 rounded-[4px] border border-[#EFEBF7] bg-[#FAF9FE] px-3 py-2 font-mono text-[11px] text-[#66617B]">
                        {conn.lastError}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFF6] pt-2.5">
                      <span className="text-[11.5px] text-[#767676]">
                        Auth: {conn.authMethod} {conn.username ? `(${conn.username})` : ''}{' '}
                        {conn.hasSecret ? '· Secret encrypted' : '· No secret set'}
                        {conn.lastCheckedAt
                          ? ` · Checked ${conn.lastCheckedAt.slice(0, 19).replace('T', ' ')}`
                          : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {canTestConns && (
                          <button
                            type="button"
                            disabled={testingId === conn.id}
                            onClick={() => handleTestProbe(conn.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[11.5px] font-medium text-[#1F1F1F] hover:border-[#6B4CE6] hover:text-[#4A2FC5] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RefreshCw
                              size={11}
                              className={testingId === conn.id ? 'animate-spin' : ''}
                            />
                            <span>{testingId === conn.id ? 'Probing…' : 'Test Probe'}</span>
                          </button>
                        )}
                        {canManageConns && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditConnection(conn)}
                              className="h-7 rounded-[4px] border border-[#D4D0E0] px-2.5 text-[11.5px] font-medium text-[#424242] hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteConn(conn.id)}
                              aria-label={`Delete ${conn.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#E5E2EE] text-[#66617B] hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add / Edit Connection Form */}
            <div className="lg:col-span-5 xl:col-span-4">
              <form
                onSubmit={handleSaveConnection}
                className="sticky top-0 space-y-3 rounded-[6px] border border-[#DCD9E6] bg-white p-4 text-[12px]"
              >
                <div className="flex items-center justify-between border-b border-[#F1EFF6] pb-2.5">
                  <div className="flex items-center gap-2">
                    <TechProductLogo technology={connTech} size={16} />
                    <h2 className="text-[13.5px] font-semibold text-[#1F1F1F]">
                      {editingConnId ? 'Edit Stack Connection' : 'Add Stack Connection'}
                    </h2>
                  </div>
                  {editingConnId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-[11.5px] font-medium text-[#6B4CE6] hover:underline cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">Technology</label>
                    <select
                      disabled={!canManageConns}
                      value={connTech}
                      onChange={(e) => handleTechChange(e.target.value as StackTechnology)}
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2"
                    >
                      <option value="kafka">Apache Kafka</option>
                      <option value="rabbitmq">RabbitMQ AMQP</option>
                      <option value="spark">Apache Spark Cluster</option>
                      <option value="elasticsearch">Elasticsearch</option>
                      <option value="postgresql">PostgreSQL</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">Environment</label>
                    <select
                      disabled={!canManageConns}
                      value={connEnv}
                      onChange={(e) => setConnEnv(e.target.value)}
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2"
                    >
                      <option value="Production">Production</option>
                      <option value="Staging">Staging</option>
                      <option value="Development">Development</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-[#242424]">Connection Name</label>
                  <input
                    required
                    disabled={!canManageConns}
                    value={connName}
                    onChange={(e) => setConnName(e.target.value)}
                    placeholder="Prod Kafka Brokers"
                    className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="mb-1 block font-medium text-[#242424]">Host / FQDN</label>
                    <input
                      required
                      disabled={!canManageConns}
                      value={connHost}
                      onChange={(e) => setConnHost(e.target.value)}
                      placeholder="broker.example.com"
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[11.5px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">Port</label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={65535}
                      disabled={!canManageConns}
                      value={connPort}
                      onChange={(e) => setConnPort(Number(e.target.value))}
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2 font-mono text-[11.5px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">Protocol</label>
                    <input
                      required
                      disabled={!canManageConns}
                      value={connProtocol}
                      onChange={(e) => setConnProtocol(e.target.value)}
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[11.5px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">
                      Topic / DB / Index
                    </label>
                    <input
                      required
                      disabled={!canManageConns}
                      value={connResource}
                      onChange={(e) => setConnResource(e.target.value)}
                      placeholder={TECH_DEFAULTS[connTech].resourcePlaceholder}
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[11.5px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">Username</label>
                    <input
                      disabled={!canManageConns}
                      value={connUsername}
                      onChange={(e) => setConnUsername(e.target.value)}
                      placeholder="service-account"
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[11.5px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#242424]">
                      Password / API Key
                    </label>
                    <input
                      type="password"
                      disabled={!canManageConns}
                      value={connSecret}
                      onChange={(e) => setConnSecret(e.target.value)}
                      placeholder="Encrypted AES-256-GCM"
                      className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 font-mono text-[11.5px]"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageConns}
                    checked={connTls}
                    onChange={(e) => setConnTls(e.target.checked)}
                    className="accent-[#6B4CE6]"
                  />
                  <span>Require TLS / SSL verification</span>
                </label>

                <button
                  type="submit"
                  disabled={!canManageConns || saving}
                  className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-3 font-semibold text-white hover:bg-[#5B3CD4] disabled:opacity-50 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>
                    {saving
                      ? 'Saving…'
                      : editingConnId
                        ? 'Update Connection'
                        : 'Save Connection'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
