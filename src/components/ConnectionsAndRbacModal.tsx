import React, { useEffect, useState } from 'react';
import {
  Activity,
  Database,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import {
  ALL_PERMISSIONS,
  type AuditEvent,
  type AuthUser,
  type DatabaseEngineStatus,
  type PermissionKey,
  type RoleDefinition,
  type StackConnection,
  type StackTechnology,
} from '../types/pipeline';
import { TechProductLogo } from './NodeIcon';

export type ManagementTab = 'connections' | 'users' | 'roles' | 'audit';

interface ConnectionsAndRbacModalProps {
  isOpen: boolean;
  initialTab: ManagementTab;
  currentUser: AuthUser;
  connections: StackConnection[];
  dbStatus: DatabaseEngineStatus | null;
  onClose: () => void;
  onConnectionsUpdated: (next: StackConnection[]) => void;
  onNotify: (message: string, tone?: 'success' | 'info') => void;
}

const TECH_DEFAULTS: Record<
  StackTechnology,
  { port: number; protocol: string; authMethod: string; resourcePlaceholder: string }
> = {
  kafka: {
    port: 9092,
    protocol: 'SASL_SSL',
    authMethod: 'SCRAM-SHA-512',
    resourcePlaceholder: 'orders.ecom.prod',
  },
  rabbitmq: {
    port: 5672,
    protocol: 'AMQPS',
    authMethod: 'AMQP_PLAIN',
    resourcePlaceholder: 'partner_order_events',
  },
  spark: {
    port: 6066,
    protocol: 'HTTPS',
    authMethod: 'BEARER_TOKEN',
    resourcePlaceholder: 'k8s-spark-cluster-02',
  },
  elasticsearch: {
    port: 9200,
    protocol: 'HTTPS',
    authMethod: 'API_KEY',
    resourcePlaceholder: 'order-analytics-v2',
  },
  postgresql: {
    port: 5432,
    protocol: 'POSTGRES',
    authMethod: 'SCRAM-SHA-256',
    resourcePlaceholder: 'public.orders_summary',
  },
};

export const ConnectionsAndRbacModal: React.FC<ConnectionsAndRbacModalProps> = ({
  isOpen,
  initialTab,
  currentUser,
  connections,
  dbStatus,
  onClose,
  onConnectionsUpdated,
  onNotify,
}) => {
  const [tab, setTab] = useState<ManagementTab>(initialTab);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Connection editor form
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

  // Users, Roles, Audit state
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [rolesList, setRolesList] = useState<RoleDefinition[]>([]);
  const [auditList, setAuditList] = useState<AuditEvent[]>([]);

  // New user form
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRoleId, setNewUserRoleId] = useState<number>(2);

  // New role form
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const canManageConns = currentUser.permissions.includes('connections:manage');
  const canTestConns = currentUser.permissions.includes('connections:test');
  const canReadUsers = currentUser.permissions.includes('users:read');
  const canManageUsers = currentUser.permissions.includes('users:manage');
  const canReadRoles = currentUser.permissions.includes('roles:read');
  const canManageRoles = currentUser.permissions.includes('roles:manage');
  const canReadAudit = currentUser.permissions.includes('audit:read');

  useEffect(() => {
    if (!isOpen) return;
    setErrorBanner(null);

    if (tab === 'users' && canReadUsers) {
      void Promise.all([apiClient.listUsers(), canReadRoles ? apiClient.listRoles() : Promise.resolve({ roles: [] })])
        .then(([uRes, rRes]) => {
          setUsersList(uRes.users);
          if (rRes.roles.length > 0) {
            setRolesList(rRes.roles);
            setNewUserRoleId(rRes.roles[0].id);
          }
        })
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load users.'));
    }

    if (tab === 'roles' && canReadRoles) {
      void apiClient
        .listRoles()
        .then((res) => setRolesList(res.roles))
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load roles.'));
    }

    if (tab === 'audit' && canReadAudit) {
      void apiClient
        .listAuditEvents()
        .then((res) => setAuditList(res.events))
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load audit trail.'));
    }
  }, [isOpen, tab, canReadUsers, canReadRoles, canReadAudit]);

  if (!isOpen) return null;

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
      setEditingConnId(undefined);
      setConnName('');
      setConnHost('');
      setConnResource('');
      setConnSecret('');
      onNotify('Saved stack connection configuration.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save connection.');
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
      onNotify('Deleted stack connection.', 'info');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete connection.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    try {
      const res = await apiClient.createUser({
        email: newUserEmail,
        displayName: newUserName,
        password: newUserPass,
        roleId: newUserRoleId,
      });
      setUsersList((prev) => [...prev, res.user]);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPass('');
      onNotify(`Created operator account ${res.user.email}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleTogglePermission = async (role: RoleDefinition, perm: PermissionKey) => {
    if (!canManageRoles) return;
    const has = role.permissions.includes(perm);
    const nextPerms = has
      ? role.permissions.filter((p) => p !== perm)
      : [...role.permissions, perm];
    if (nextPerms.length === 0) return;

    try {
      const res = await apiClient.updateRolePermissions(role.id, nextPerms);
      setRolesList((prev) => prev.map((r) => (r.id === role.id ? res.role : r)));
      onNotify(`Updated granular permissions for "${role.name}".`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    try {
      const res = await apiClient.createRole({
        name: newRoleName,
        description: newRoleDesc || 'Custom RBAC role',
        permissions: ['pipelines:read', 'connections:read'],
      });
      setRolesList((prev) => [...prev, res.role]);
      setNewRoleName('');
      setNewRoleDesc('');
      onNotify(`Created role "${res.role.name}".`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create role.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181526]/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-[960px] flex-col overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E0E0E0] bg-[#F5F3FA] px-5 py-3.5">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#1F1F1F]">
              Infrastructure Connections & Granular RBAC
            </h2>
            {dbStatus && (
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#5C5C5C]">
                <Database size={12} className="text-[#6B4CE6]" />
                <span>
                  Platform DB:{' '}
                  <strong className="font-mono text-[#1F1F1F]">
                    {dbStatus.engine === 'postgresql'
                      ? `PostgreSQL Drizzle (${dbStatus.host}:${dbStatus.port}/${dbStatus.database})`
                      : `Local Store (${dbStatus.error ?? 'Configure DB_HOST for PostgreSQL'})`}
                  </strong>
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close management modal"
            className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[#5C5C5C] hover:bg-[#EAE5F6] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-5 border-b border-[#E0E0E0] bg-white px-5 pt-2">
          {(
            [
              { id: 'connections', label: 'Stack Connections (Kafka / RMQ / Spark / ES / PG)' },
              { id: 'users', label: 'Users & Accounts' },
              { id: 'roles', label: 'Granular Roles Matrix' },
              { id: 'audit', label: 'Security Audit Trail' },
            ] as { id: ManagementTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative pb-2.5 text-[12px] whitespace-nowrap cursor-pointer ${
                  active
                    ? 'font-semibold text-[#6B4CE6]'
                    : 'font-medium text-[#5C5C5C] hover:text-[#1F1F1F]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-t bg-[#6B4CE6]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-[12px]">
          {errorBanner && (
            <div className="mb-3 rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-[#DC2626]">
              {errorBanner}
            </div>
          )}

          {tab === 'connections' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Connection List */}
              <div className="space-y-2.5 lg:col-span-7">
                {connections.map((conn) => (
                  <div
                    key={conn.id}
                    className="rounded-[6px] border border-[#DCD9E6] bg-white p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#E2DFEC] bg-white">
                            <TechProductLogo technology={conn.technology} size={15} />
                          </span>
                          <span className="font-mono text-[10.5px] font-semibold uppercase text-[#4A2FC5]">
                            {conn.technology}
                          </span>
                          <span className="text-[#CBC6DA]">·</span>
                          <span className="font-semibold text-[#1F1F1F]">{conn.name}</span>
                          <span className="text-[#CBC6DA]">·</span>
                          <span className="text-[11px] text-[#5C5C5C]">
                            {conn.environment}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#5C5C5C]">
                          {conn.protocol}://{conn.host}:{conn.port} · {conn.databaseOrTopic}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-[4px] px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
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
                      <div className="mt-2 rounded-[4px] bg-[#FAF9FE] px-2.5 py-1.5 font-mono text-[10.5px] text-[#66617B]">
                        {conn.lastError}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#F1EFF6] pt-2">
                      <span className="text-[11px] text-[#767676]">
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
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[11px] font-medium text-[#1F1F1F] hover:border-[#6B4CE6] hover:text-[#4A2FC5] cursor-pointer"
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
                              className="h-7 rounded-[4px] border border-[#D4D0E0] px-2.5 text-[11px] font-medium text-[#424242] hover:bg-[#F5F3FA] cursor-pointer"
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
                ))}
              </div>

              {/* Add / Edit Connection Form */}
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleSaveConnection}
                  className="space-y-2.5 rounded-[6px] border border-[#DCD9E6] bg-[#FAF9FE] p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold text-[#1F1F1F]">
                      {editingConnId ? 'Edit Stack Connection' : 'Add Stack Connection'}
                    </h3>
                    {editingConnId && (
                      <button
                        type="button"
                        onClick={() => setEditingConnId(undefined)}
                        className="text-[11px] text-[#6B4CE6] hover:underline cursor-pointer"
                      >
                        Cancel edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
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

                  <div className="grid grid-cols-3 gap-2">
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

                  <div className="grid grid-cols-2 gap-2">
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

                  <div className="grid grid-cols-2 gap-2">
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
                    disabled={!canManageConns}
                    className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#6B4CE6] px-3 font-semibold text-white hover:bg-[#5B3CD4] disabled:opacity-50 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>{editingConnId ? 'Update Connection' : 'Save Connection'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              {!canReadUsers ? (
                <div className="rounded-[6px] border border-[#E2DFEC] p-6 text-center text-[#5C5C5C]">
                  Your role ({currentUser.roleName}) does not have <span className="font-mono">users:read</span> permission.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] lg:col-span-8">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE] text-[11px] font-semibold text-[#424242]">
                        <tr>
                          <th className="px-3 py-2">Operator</th>
                          <th className="px-3 py-2">Role Assignment</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1EFF6]">
                        {usersList.map((u) => (
                          <tr key={u.id}>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-[#1F1F1F]">{u.displayName}</div>
                              <div className="font-mono text-[11px] text-[#66617B]">{u.email}</div>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                disabled={!canManageUsers || u.id === currentUser.id}
                                value={u.roleId}
                                onChange={async (e) => {
                                  const nextRoleId = Number(e.target.value);
                                  setErrorBanner(null);
                                  try {
                                    const res = await apiClient.updateUser(u.id, { roleId: nextRoleId });
                                    setUsersList((prev) =>
                                      prev.map((item) => (item.id === u.id ? res.user : item))
                                    );
                                    onNotify(`Assigned role ${res.user.roleName} to ${u.email}.`);
                                  } catch (err) {
                                    setErrorBanner(
                                      err instanceof Error ? err.message : 'Failed to update user role.'
                                    );
                                  }
                                }}
                                className="h-7 rounded-[4px] border border-[#D4D0E0] bg-white px-2 text-[11.5px]"
                              >
                                {rolesList.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                disabled={!canManageUsers || u.id === currentUser.id}
                                onClick={async () => {
                                  setErrorBanner(null);
                                  try {
                                    const res = await apiClient.updateUser(u.id, {
                                      isActive: !u.isActive,
                                    });
                                    setUsersList((prev) =>
                                      prev.map((item) => (item.id === u.id ? res.user : item))
                                    );
                                    onNotify(
                                      `${res.user.email} is now ${res.user.isActive ? 'Active' : 'Disabled'}.`
                                    );
                                  } catch (err) {
                                    setErrorBanner(
                                      err instanceof Error ? err.message : 'Failed to update user status.'
                                    );
                                  }
                                }}
                                className={`rounded-[4px] px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                                  u.isActive
                                    ? 'bg-[#ECFDF5] text-[#15803D]'
                                    : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                              >
                                {u.isActive ? 'Active' : 'Disabled'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {canManageUsers && (
                    <form
                      onSubmit={handleCreateUser}
                      className="space-y-2.5 rounded-[6px] border border-[#DCD9E6] bg-[#FAF9FE] p-4 lg:col-span-4"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[#1F1F1F]">
                        <UserPlus size={14} className="text-[#6B4CE6]" />
                        <span>Provision Operator</span>
                      </div>
                      <input
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Display Name"
                        className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      />
                      <input
                        required
                        type="email"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="email@company.com"
                        className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      />
                      <input
                        required
                        type="password"
                        minLength={8}
                        value={newUserPass}
                        onChange={(e) => setNewUserPass(e.target.value)}
                        placeholder="Initial password (min 8)"
                        className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      />
                      <select
                        value={newUserRoleId}
                        onChange={(e) => setNewUserRoleId(Number(e.target.value))}
                        className="h-8 w-full rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      >
                        {rolesList.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="h-8 w-full rounded-[4px] bg-[#6B4CE6] font-semibold text-white hover:bg-[#5B3CD4] cursor-pointer"
                      >
                        Create User
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-4">
              {!canReadRoles ? (
                <div className="rounded-[6px] border border-[#E2DFEC] p-6 text-center text-[#5C5C5C]">
                  Your role ({currentUser.roleName}) does not have <span className="font-mono">roles:read</span> permission.
                </div>
              ) : (
                <>
                  {canManageRoles && (
                    <form
                      onSubmit={handleCreateRole}
                      className="flex flex-wrap items-center gap-2 rounded-[6px] border border-[#DCD9E6] bg-[#FAF9FE] p-3"
                    >
                      <Shield size={15} className="text-[#6B4CE6]" />
                      <input
                        required
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        placeholder="New Role Name (e.g. Data Engineer)"
                        className="h-8 flex-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      />
                      <input
                        value={newRoleDesc}
                        onChange={(e) => setNewRoleDesc(e.target.value)}
                        placeholder="Role description"
                        className="h-8 flex-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                      />
                      <button
                        type="submit"
                        className="h-8 rounded-[4px] bg-[#6B4CE6] px-3.5 font-semibold text-white hover:bg-[#5B3CD4] cursor-pointer"
                      >
                        Add Custom Role
                      </button>
                    </form>
                  )}

                  <div className="overflow-x-auto rounded-[6px] border border-[#DCD9E6]">
                    <table className="w-full text-left text-[11.5px]">
                      <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE]">
                        <tr>
                          <th className="px-3 py-2 font-semibold text-[#1F1F1F]">Granular Permission</th>
                          {rolesList.map((r) => (
                            <th key={r.id} className="px-3 py-2 text-center font-semibold text-[#1F1F1F]">
                              {r.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1EFF6]">
                        {ALL_PERMISSIONS.map((perm) => (
                          <tr key={perm.key} className="hover:bg-[#FAF9FE]">
                            <td className="px-3 py-2">
                              <div className="font-medium text-[#1F1F1F]">{perm.label}</div>
                              <div className="font-mono text-[10px] text-[#767676]">
                                {perm.group} · {perm.key}
                              </div>
                            </td>
                            {rolesList.map((role) => {
                              const checked = role.permissions.includes(perm.key);
                              return (
                                <td key={role.id} className="px-3 py-2 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={!canManageRoles || role.name === 'Super Admin'}
                                    checked={checked}
                                    onChange={() => handleTogglePermission(role, perm.key)}
                                    aria-label={`${perm.key} for ${role.name}`}
                                    className="h-4 w-4 accent-[#6B4CE6] cursor-pointer disabled:cursor-not-allowed"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6]">
              {!canReadAudit ? (
                <div className="p-6 text-center text-[#5C5C5C]">
                  Your role lacks <span className="font-mono">audit:read</span> permission.
                </div>
              ) : auditList.length === 0 ? (
                <div className="p-6 text-center text-[#5C5C5C]">
                  No audit events recorded yet.
                </div>
              ) : (
                <table className="w-full text-left text-[11.5px]">
                  <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE] font-semibold text-[#424242]">
                    <tr>
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2">Actor / Role</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF6]">
                    {auditList.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-3 py-2 font-mono text-[10.5px] text-[#66617B] tabular-nums">
                          {ev.createdAt.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-medium text-[#1F1F1F]">{ev.actorEmail}</span>{' '}
                          <span className="text-[#767676]">({ev.actorRole})</span>
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-[#6B4CE6]">
                          <span className="inline-flex items-center gap-1">
                            <Activity size={11} />
                            {ev.action}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[#424242]">{ev.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
