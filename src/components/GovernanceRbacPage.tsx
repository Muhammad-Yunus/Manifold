import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Database,
  Shield,
  UserPlus,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import {
  ALL_PERMISSIONS,
  type AuditEvent,
  type AuthUser,
  type DatabaseEngineStatus,
  type PermissionKey,
  type RoleDefinition,
} from '../types/pipeline';

export type GovernanceTab = 'users' | 'roles' | 'audit';

interface GovernanceRbacPageProps {
  currentUser: AuthUser;
  dbStatus: DatabaseEngineStatus | null;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
  onBackToStudio: () => void;
}

export const GovernanceRbacPage: React.FC<GovernanceRbacPageProps> = ({
  currentUser,
  dbStatus,
  onNotify,
  onBackToStudio,
}) => {
  const [tab, setTab] = useState<GovernanceTab>('roles');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [rolesList, setRolesList] = useState<RoleDefinition[]>([]);
  const [auditList, setAuditList] = useState<AuditEvent[]>([]);

  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRoleId, setNewUserRoleId] = useState<number>(2);

  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  const canReadUsers = currentUser.permissions.includes('users:read');
  const canManageUsers = currentUser.permissions.includes('users:manage');
  const canReadRoles = currentUser.permissions.includes('roles:read');
  const canManageRoles = currentUser.permissions.includes('roles:manage');
  const canReadAudit = currentUser.permissions.includes('audit:read');

  useEffect(() => {
    setErrorBanner(null);

    if (tab === 'users' && canReadUsers) {
      setLoading(true);
      void Promise.all([
        apiClient.listUsers(),
        canReadRoles ? apiClient.listRoles() : Promise.resolve({ roles: [] }),
      ])
        .then(([uRes, rRes]) => {
          setUsersList(uRes.users);
          if (rRes.roles.length > 0) {
            setRolesList(rRes.roles);
            setNewUserRoleId(rRes.roles[0].id);
          }
        })
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load users.'))
        .finally(() => setLoading(false));
    }

    if (tab === 'roles' && canReadRoles) {
      setLoading(true);
      void apiClient
        .listRoles()
        .then((res) => setRolesList(res.roles))
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load roles.'))
        .finally(() => setLoading(false));
    }

    if (tab === 'audit' && canReadAudit) {
      setLoading(true);
      void apiClient
        .listAuditEvents()
        .then((res) => setAuditList(res.events))
        .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Failed to load audit trail.'))
        .finally(() => setLoading(false));
    }
  }, [tab, canReadUsers, canReadRoles, canReadAudit]);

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
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAFAFA]">
      {/* Page Header */}
      <div className="shrink-0 border-b border-[#E0E0E0] bg-white px-6 pt-4">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 pb-4">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1F]">
              RBAC, Users & Security Audit
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#5C5C5C]">
              <span>
                Signed in as{' '}
                <strong className="font-semibold text-[#1F1F1F]">{currentUser.displayName}</strong>
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>{currentUser.roleName}</span>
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

        {/* Sub-tabs */}
        <div className="mx-auto flex max-w-[1320px] items-center gap-6">
          {(
            [
              { id: 'roles', label: 'Granular Roles Matrix' },
              { id: 'users', label: 'Users & Accounts' },
              { id: 'audit', label: 'Security Audit Trail' },
            ] as { id: GovernanceTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative pb-2.5 text-[12.5px] whitespace-nowrap cursor-pointer ${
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
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1320px] text-[12px]">
          {errorBanner && (
            <div className="mb-4 rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[#DC2626]">
              {errorBanner}
            </div>
          )}

          {loading ? (
            <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-10 text-center text-[#5C5C5C]">
              Loading governance records…
            </div>
          ) : (
            <>
              {tab === 'users' && (
                <div className="space-y-4">
                  {!canReadUsers ? (
                    <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-8 text-center text-[#5C5C5C]">
                      Your role ({currentUser.roleName}) does not have{' '}
                      <span className="font-mono">users:read</span> permission.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                      <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white lg:col-span-8">
                        <table className="w-full text-left text-[12px]">
                          <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE] text-[11px] font-semibold text-[#424242]">
                            <tr>
                              <th className="px-4 py-2.5">Operator</th>
                              <th className="px-4 py-2.5">Role Assignment</th>
                              <th className="px-4 py-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1EFF6]">
                            {usersList.map((u) => (
                              <tr key={u.id} className="hover:bg-[#FAF9FE]">
                                <td className="px-4 py-2.5">
                                  <div className="font-semibold text-[#1F1F1F]">
                                    {u.displayName}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#66617B]">
                                    {u.email}
                                  </div>
                                </td>
                                <td className="px-4 py-2.5">
                                  <select
                                    disabled={!canManageUsers || u.id === currentUser.id}
                                    value={u.roleId}
                                    onChange={async (e) => {
                                      const nextRoleId = Number(e.target.value);
                                      setErrorBanner(null);
                                      try {
                                        const res = await apiClient.updateUser(u.id, {
                                          roleId: nextRoleId,
                                        });
                                        setUsersList((prev) =>
                                          prev.map((item) => (item.id === u.id ? res.user : item))
                                        );
                                        onNotify(
                                          `Assigned role ${res.user.roleName} to ${u.email}.`
                                        );
                                      } catch (err) {
                                        setErrorBanner(
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to update user role.'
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
                                <td className="px-4 py-2.5">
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
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to update user status.'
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
                          className="h-fit space-y-2.5 rounded-[6px] border border-[#DCD9E6] bg-white p-4 lg:col-span-4"
                        >
                          <div className="flex items-center gap-1.5 border-b border-[#F1EFF6] pb-2 font-semibold text-[#1F1F1F]">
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
                    <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-8 text-center text-[#5C5C5C]">
                      Your role ({currentUser.roleName}) does not have{' '}
                      <span className="font-mono">roles:read</span> permission.
                    </div>
                  ) : (
                    <>
                      {canManageRoles && (
                        <form
                          onSubmit={handleCreateRole}
                          className="flex flex-wrap items-center gap-2.5 rounded-[6px] border border-[#DCD9E6] bg-white p-3.5"
                        >
                          <Shield size={15} className="text-[#6B4CE6]" />
                          <input
                            required
                            value={newRoleName}
                            onChange={(e) => setNewRoleName(e.target.value)}
                            placeholder="New Role Name (e.g. Data Engineer)"
                            className="h-8 min-w-[200px] flex-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                          />
                          <input
                            value={newRoleDesc}
                            onChange={(e) => setNewRoleDesc(e.target.value)}
                            placeholder="Role description"
                            className="h-8 min-w-[220px] flex-1 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5"
                          />
                          <button
                            type="submit"
                            className="h-8 rounded-[4px] bg-[#6B4CE6] px-4 font-semibold text-white hover:bg-[#5B3CD4] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Add Custom Role
                          </button>
                        </form>
                      )}

                      <div className="overflow-x-auto rounded-[6px] border border-[#DCD9E6] bg-white">
                        <table className="w-full text-left text-[12px]">
                          <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE]">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold text-[#1F1F1F]">
                                Granular Permission
                              </th>
                              {rolesList.map((r) => (
                                <th
                                  key={r.id}
                                  className="px-4 py-2.5 text-center font-semibold text-[#1F1F1F]"
                                >
                                  {r.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1EFF6]">
                            {ALL_PERMISSIONS.map((perm) => (
                              <tr key={perm.key} className="hover:bg-[#FAF9FE]">
                                <td className="px-4 py-2.5">
                                  <div className="font-medium text-[#1F1F1F]">{perm.label}</div>
                                  <div className="font-mono text-[10.5px] text-[#767676]">
                                    {perm.group} · {perm.key}
                                  </div>
                                </td>
                                {rolesList.map((role) => {
                                  const checked = role.permissions.includes(perm.key);
                                  return (
                                    <td key={role.id} className="px-4 py-2.5 text-center">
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
                <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white">
                  {!canReadAudit ? (
                    <div className="p-8 text-center text-[#5C5C5C]">
                      Your role lacks <span className="font-mono">audit:read</span> permission.
                    </div>
                  ) : auditList.length === 0 ? (
                    <div className="p-8 text-center text-[#5C5C5C]">
                      No audit events recorded yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#E2DFEC] bg-[#FAF9FE] font-semibold text-[#424242]">
                        <tr>
                          <th className="px-4 py-2.5">Timestamp</th>
                          <th className="px-4 py-2.5">Actor / Role</th>
                          <th className="px-4 py-2.5">Action</th>
                          <th className="px-4 py-2.5">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1EFF6]">
                        {auditList.map((ev) => (
                          <tr key={ev.id} className="hover:bg-[#FAF9FE]">
                            <td className="px-4 py-2.5 font-mono text-[11px] text-[#66617B] tabular-nums whitespace-nowrap">
                              {ev.createdAt.slice(0, 19).replace('T', ' ')}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span className="font-medium text-[#1F1F1F]">{ev.actorEmail}</span>{' '}
                              <span className="text-[#767676]">({ev.actorRole})</span>
                            </td>
                            <td className="px-4 py-2.5 font-mono font-semibold text-[#6B4CE6] whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                <Activity size={11} />
                                {ev.action}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[#424242]">{ev.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
};
