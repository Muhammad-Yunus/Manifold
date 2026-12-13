import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { ApiError, apiClient, setAuthToken } from '../services/apiClient';
import type { AuthUser } from '../types/pipeline';

interface AuthGateProps {
  needsBootstrap: boolean;
  requiresPasscode: boolean;
  onRefreshStatus: () => Promise<void>;
  onAuthenticated: (user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsBootstrap,
  requiresPasscode,
  onRefreshStatus,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (needsBootstrap) {
        const res = await apiClient.bootstrapAdmin({
          email,
          displayName,
          password,
          passcode: passcode || undefined,
        });
        if (!res?.token || !res?.user?.id) {
          throw new Error('Server returned an incomplete registration response. Please retry.');
        }
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiClient.login({ email, password });
        if (!res?.token || !res?.user?.id) {
          throw new Error('Server returned an incomplete login response. Please retry.');
        }
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 401 ||
          err.status === 403 ||
          err.status === 409 ||
          err.requiresPasscode !== undefined)
      ) {
        await onRefreshStatus();
      }
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#F5F3FA] p-4">
      <div className="w-full max-w-[420px] overflow-hidden rounded-[8px] border border-[#DCD9E6] bg-white shadow-[0_12px_32px_rgba(31,27,58,0.10)]">
        <div className="border-b border-[#E5E2EE] bg-[#FAF9FE] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#D9D2F2] bg-[#EDE9FE] text-[#6B4CE6]">
              {needsBootstrap ? <ShieldCheck size={19} /> : <Lock size={18} />}
            </div>
            <div>
              <h1 className="text-[16px] font-semibold text-[#1F1F1F]">
                Manifold — Unified Streaming Studio
              </h1>
              <p className="text-[12px] text-[#5C5C5C]">
                {needsBootstrap
                  ? 'First-run setup: claim the Super Admin account'
                  : 'Sign in with your platform operator credentials'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-6 text-[12.5px]">
          {error && (
            <div className="rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]">
              {error}
            </div>
          )}

          {needsBootstrap && (
            <div>
              <label className="mb-1 block font-semibold text-[#242424]">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Rivera"
                className="h-9 w-full rounded-[4px] border border-[#D4D0E0] px-3 text-[13px] focus:border-[#6B4CE6] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold text-[#242424]">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@company.com"
              className="h-9 w-full rounded-[4px] border border-[#D4D0E0] px-3 text-[13px] focus:border-[#6B4CE6] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#242424]">
              Password {needsBootstrap && <span className="font-normal text-[#767676]">(min 8 chars)</span>}
            </label>
            <input
              type="password"
              required
              autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
              minLength={needsBootstrap ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-9 w-full rounded-[4px] border border-[#D4D0E0] px-3 text-[13px] focus:border-[#6B4CE6] focus:outline-none"
            />
          </div>

          {needsBootstrap && requiresPasscode && (
            <div>
              <label className="mb-1 block font-semibold text-[#242424]">
                Admin Bootstrap Passcode
              </label>
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  name="bootstrap-passcode"
                  autoComplete="off"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter ADMIN_BOOTSTRAP_PASSCODE secret"
                  className="h-9 w-full rounded-[4px] border border-[#D4D0E0] pr-9 pl-3 text-[13px] focus:border-[#6B4CE6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-[#6B6B6B] hover:text-[#242424] cursor-pointer"
                >
                  {showPasscode ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#666666]">
                Must match <code className="font-mono text-[#4B369D]">ADMIN_BOOTSTRAP_PASSCODE</code> in Settings → Secrets (not a new password). Remove that Secret if you want open first-run setup.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex h-9 w-full items-center justify-center rounded-[4px] bg-[#6B4CE6] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B3CD4] disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Verifying…'
              : needsBootstrap
                ? 'Initialize Super Admin & Enter Studio'
                : 'Sign In to Studio'}
          </button>
        </form>
      </div>
    </div>
  );
};
