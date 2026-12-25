import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { isAndroidDevice } from '../lib/deviceNotifications';
import { formatStatus } from '../lib/presentation';
import {
  buildWaitlistCsv,
  generateEarlyAccessGrants,
  getEarlyAccessGrants,
  getWaitlistSignups,
  updateWaitlistSignup,
  type EarlyAccessGrant,
  type EarlyAccessPrivilegeType,
  type WaitlistSignup,
  type WaitlistStatus,
} from '../services/earlyAccessAdminApi';
import '../styles/early-access.css';

function formatDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function clampInt(value: string, fallback: number, min: number, max: number) {
  const numeric = Math.trunc(Number(value));
  return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : fallback;
}

function privilegeValueFor(type: EarlyAccessPrivilegeType, plusDays: string, boostCredits: string): Record<string, unknown> {
  const days = clampInt(plusDays, 14, 1, 90);
  const credits = clampInt(boostCredits, 1, 1, 10);
  if (type === 'plus_trial_days') return { days };
  if (type === 'boost_credit') return { credits };
  if (type === 'combined') {
    return {
      early_supporter: true,
      priority_verification: true,
      plus_trial_days: days,
      boost_credits: credits,
    };
  }
  return {};
}

export default function EarlyAccessAdminPanel({ roles, aal }: { roles: string[]; aal: string }) {
  // Waitlist and grant administration is a web-only staff workflow and is absent from Android APK routes.
  const webOnly = !isAndroidDevice() && Capacitor.getPlatform() === 'web';
  const allowed = webOnly && aal === 'aal2' && roles.includes('admin');
  const [filter, setFilter] = useState<WaitlistStatus | ''>('');
  const [signups, setSignups] = useState<WaitlistSignup[]>([]);
  const [grants, setGrants] = useState<EarlyAccessGrant[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [rowBusyId, setRowBusyId] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantError, setGrantError] = useState('');
  const [grantMessage, setGrantMessage] = useState('');
  const [generated, setGenerated] = useState<EarlyAccessGrant[]>([]);
  const [privilegeType, setPrivilegeType] = useState<EarlyAccessPrivilegeType>('early_supporter');
  const [plusDays, setPlusDays] = useState('14');
  const [boostCredits, setBoostCredits] = useState('1');
  const [count, setCount] = useState('1');
  const [email, setEmail] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [expires, setExpires] = useState('');
  const [revision, setRevision] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!allowed) {
      setSignups([]);
      setGrants([]);
      setLoading(false);
      setError('');
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    void Promise.all([getWaitlistSignups(filter || undefined), getEarlyAccessGrants()])
      .then(([nextSignups, nextGrants]) => {
        if (!active) return;
        setSignups(nextSignups);
        setGrants(nextGrants);
      })
      .catch((cause) => {
        if (!active) return;
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        setError(offline
          ? "You're offline. Connect to the internet to load Early Access tools."
          : cause instanceof Error && cause.message
            ? cause.message
            : 'The Early Access waitlist could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [allowed, filter, revision]);

  if (!allowed) return null;

  const isMulti = Math.trunc(Number(count)) > 1;
  const showPlusDays = privilegeType === 'plus_trial_days' || privilegeType === 'combined';
  const showBoostCredits = privilegeType === 'boost_credit' || privilegeType === 'combined';

  const updateStatus = async (row: WaitlistSignup, status: WaitlistStatus) => {
    if (rowBusyId) return;
    setRowBusyId(row.id);
    setMessage('');
    setError('');
    try {
      const update = await updateWaitlistSignup(row.id, status);
      if (!mounted.current) return;
      setSignups((current) => current.flatMap((item) => {
        if (item.id !== row.id) return [item];
        if (filter && update.status !== filter) return [];
        return [{
          ...item,
          status: update.status,
          invitedAt: update.invitedAt ?? item.invitedAt,
          acceptedAt: update.acceptedAt ?? item.acceptedAt,
        }];
      }));
      setMessage('Waitlist status updated.');
    } catch (cause) {
      if (mounted.current) {
        setError(cause instanceof Error && cause.message ? cause.message : 'The waitlist status could not be updated.');
      }
    } finally {
      if (mounted.current) setRowBusyId('');
    }
  };

  const exportCsv = () => {
    if (!signups.length) return;
    const csv = buildWaitlistCsv(signups);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'signal-early-access-waitlist.csv';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const submitGrants = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (grantBusy) return;
    const total = Math.trunc(Number(count));
    const multi = Number.isFinite(total) && total > 1;
    setGrantBusy(true);
    setGrantError('');
    setGrantMessage('');
    setGenerated([]);
    try {
      const result = await generateEarlyAccessGrants({
        privilegeType,
        privilegeValue: privilegeValueFor(privilegeType, plusDays, boostCredits),
        count: total,
        email: multi ? null : email,
        inviteCode: multi ? null : customCode,
        expiresAt: expires || null,
      });
      if (!mounted.current) return;
      setGenerated(result);
      setGrantMessage(result.length === 1 ? 'Invite code generated.' : `${result.length} invite codes generated.`);
      setGrants((current) => [...result, ...current.filter((existing) => !result.some((grant) => grant.id === existing.id))]);
      setEmail('');
      setCustomCode('');
    } catch (cause) {
      if (!mounted.current) return;
      setGrantError(cause instanceof Error && cause.message ? cause.message : 'Invite codes could not be generated.');
    } finally {
      if (mounted.current) setGrantBusy(false);
    }
  };

  const changeCount = (value: string) => {
    setCount(value);
    if (Math.trunc(Number(value)) > 1) {
      setEmail('');
      setCustomCode('');
    }
  };

  return (
    <section className="panel product-workspace-panel early-admin" aria-label="Early Access administration" data-early-admin>
      <div className="early-admin-head">
        <div>
          <span className="eyebrow">WEB ADMIN</span>
          <h3>Early Access waitlist and invites</h3>
          <p className="early-access-copy">Manage public waitlist signups and generate server-backed Early Access grants. This console is available only in the web admin and never in the mobile app.</p>
        </div>
        <button type="button" className="outline-button" disabled={loading || grantBusy || Boolean(rowBusyId)} onClick={() => setRevision((value) => value + 1)}>
          <RefreshCw size={15} /> Refresh Early Access tools
        </button>
      </div>

      {message && <div className="product-status-message" role="status">{message}</div>}
      {error && <div className="product-status-message error" role="alert">{error}</div>}

      {loading ? (
        <div className="product-empty" role="status">Loading Early Access admin tools…</div>
      ) : (
        <>
          <div className="early-admin-head">
            <div>
              <h4>Early Access waitlist</h4>
              <p className="early-access-copy">Newest public signups appear first. Export the current filtered list as CSV.</p>
            </div>
          </div>

          <div className="early-admin-toolbar">
            <label htmlFor="early-admin-waitlist-filter">Waitlist status
              <select
                id="early-admin-waitlist-filter"
                value={filter}
                disabled={loading || Boolean(rowBusyId)}
                onChange={(event) => setFilter(event.target.value as WaitlistStatus | '')}
              >
                <option value="">All</option>
                <option value="waiting">Waiting</option>
                <option value="invited">Invited</option>
                <option value="accepted">Accepted</option>
                <option value="declined">Declined</option>
              </select>
            </label>
            <button type="button" className="outline-button" disabled={loading || signups.length === 0} onClick={exportCsv}>
              <Download size={15} /> Export waitlist CSV
            </button>
          </div>

          {signups.length === 0 ? (
            <div className="empty-state compact-empty" role="status">
              <div className="empty-illustration"><ShieldCheck size={22} /></div>
              <h4>{filter ? 'No waitlist signups match this status' : 'No waitlist signups yet'}</h4>
              <p>{filter ? 'Choose another status to see other signups.' : 'New public waitlist signups appear here.'}</p>
            </div>
          ) : (
            <div className="early-admin-list">
              {signups.map((row) => (
                <article className="early-admin-row" key={row.id} data-early-waitlist-row data-email={row.email}>
                  <div className="early-admin-row-head">
                    <div>
                      <strong>{row.name || row.email}</strong>
                      {row.name && <p className="early-admin-meta">{row.email}</p>}
                    </div>
                    <span className={`early-admin-pill status-${row.status}`}>{formatStatus(row.status)}</span>
                  </div>
                  <p className="early-admin-meta">
                    <span>{formatStatus(row.roleIntent)}</span>
                    {row.state && <span>{row.state}</span>}
                    <span>{row.country}</span>
                    {row.referralCode && <span>Referral {row.referralCode}</span>}
                    {row.createdAt && <span>Joined {formatDate(row.createdAt)}</span>}
                  </p>
                  <div className="early-admin-actions">
                    {row.status !== 'invited' && row.status !== 'accepted' && (
                      <button type="button" className="outline-button" disabled={Boolean(rowBusyId) || loading} onClick={() => void updateStatus(row, 'invited')}>Mark invited</button>
                    )}
                    {row.status !== 'accepted' && (
                      <button type="button" className="outline-button" disabled={Boolean(rowBusyId) || loading} onClick={() => void updateStatus(row, 'accepted')}>Mark accepted</button>
                    )}
                    {row.status !== 'declined' && (
                      <button type="button" className="outline-button" disabled={Boolean(rowBusyId) || loading} onClick={() => void updateStatus(row, 'declined')}>Decline</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          <form className="early-admin-form" onSubmit={(event) => void submitGrants(event)} noValidate>
            <h4>Generate Early Access invite codes</h4>
            <p className="early-access-copy">Codes are stored on the server and apply perks only when redeemed or matched to an account by email.</p>
            <div className="early-admin-grid">
              <label htmlFor="early-admin-privilege-type">Privilege
                <select
                  id="early-admin-privilege-type"
                  value={privilegeType}
                  disabled={grantBusy}
                  onChange={(event) => setPrivilegeType(event.target.value as EarlyAccessPrivilegeType)}
                >
                  <option value="early_supporter">Early Supporter badge</option>
                  <option value="priority_verification">Priority verification queue</option>
                  <option value="plus_trial_days">Plus trial days</option>
                  <option value="boost_credit">Boost credit</option>
                  <option value="combined">Combined early pack</option>
                </select>
              </label>
              {showPlusDays && (
                <label htmlFor="early-admin-plus-days">Plus trial days
                  <input
                    id="early-admin-plus-days"
                    type="number"
                    min={1}
                    max={90}
                    step={1}
                    inputMode="numeric"
                    value={plusDays}
                    disabled={grantBusy}
                    onChange={(event) => setPlusDays(event.target.value)}
                  />
                </label>
              )}
              {showBoostCredits && (
                <label htmlFor="early-admin-boost-credits">Boost credits
                  <input
                    id="early-admin-boost-credits"
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    inputMode="numeric"
                    value={boostCredits}
                    disabled={grantBusy}
                    onChange={(event) => setBoostCredits(event.target.value)}
                  />
                </label>
              )}
              <label htmlFor="early-admin-count">How many codes
                <input
                  id="early-admin-count"
                  type="number"
                  min={1}
                  max={50}
                  step={1}
                  inputMode="numeric"
                  value={count}
                  disabled={grantBusy}
                  onChange={(event) => changeCount(event.target.value)}
                />
              </label>
              <label htmlFor="early-admin-email">Bind to email (optional)
                <input
                  id="early-admin-email"
                  type="email"
                  autoComplete="off"
                  placeholder={isMulti ? 'One code at a time' : 'name@example.com'}
                  value={email}
                  disabled={grantBusy || isMulti}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label htmlFor="early-admin-custom-code">Custom invite code (optional)
                <input
                  id="early-admin-custom-code"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={40}
                  placeholder={isMulti ? 'Generated automatically' : 'SIGNAL-XXXXXXXX'}
                  value={customCode}
                  disabled={grantBusy || isMulti}
                  onChange={(event) => setCustomCode(event.target.value)}
                />
              </label>
              <label htmlFor="early-admin-expires">Expires (optional)
                <input
                  id="early-admin-expires"
                  type="datetime-local"
                  value={expires}
                  disabled={grantBusy}
                  onChange={(event) => setExpires(event.target.value)}
                />
              </label>
            </div>
            <div className="early-admin-actions">
              <button type="submit" className="primary-button" disabled={grantBusy}>
                {grantBusy ? 'Generating…' : isMulti ? 'Generate invite codes' : 'Generate invite code'}
              </button>
            </div>
            {grantError && <p className="early-admin-feedback error" role="alert">{grantError}</p>}
            {grantMessage && <p className="early-admin-feedback" role="status">{grantMessage}</p>}
            {generated.length > 0 && (
              <div className="early-admin-generated" role="status">
                <strong>{generated.length === 1 ? 'New invite code' : 'New invite codes'}</strong>
                {generated.map((grant) => (
                  <div className="early-admin-actions" key={grant.id}>
                    <code data-early-generated-code>{grant.inviteCode}</code>
                    <span>{formatStatus(grant.privilegeType)}{grant.email ? ` · ${grant.email}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="early-admin-head">
            <div>
              <h4>Early access grants</h4>
              <p className="early-access-copy">Server-issued invite codes and their redemption status.</p>
            </div>
          </div>
          {grants.length === 0 ? (
            <p className="early-admin-empty">No early access grants yet.</p>
          ) : (
            <div className="early-admin-list">
              {grants.map((grant) => (
                <article className="early-admin-row" key={grant.id} data-early-grant-row>
                  <div className="early-admin-row-head">
                    <div>
                      <strong>{grant.email || 'Open invite code'}</strong>
                      <p className="early-admin-meta"><code>{grant.inviteCode}</code></p>
                    </div>
                    <span className={`early-admin-pill status-${grant.status}`}>{formatStatus(grant.status)}</span>
                  </div>
                  <p className="early-admin-meta">
                    <span>{formatStatus(grant.privilegeType)}</span>
                    {grant.expiresAt && <span>Expires {formatDate(grant.expiresAt)}</span>}
                    {grant.redeemedAt && <span>Redeemed {formatDate(grant.redeemedAt)}</span>}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
