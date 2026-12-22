import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readStored, storeValue } from '../utils/preferences.mjs';
import {
  readingKinds, emptyReadingData, normalizeList, itemKey, itemChanges,
  cloudRowsToReadingData, guestImport,
} from '../utils/account-data.mjs';

const url = import.meta.env?.VITE_SUPABASE_URL?.trim();
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

function isPublicKey(value) {
  if (value?.startsWith('sb_publishable_')) return true;
  // Older Supabase projects have a JWT anon key instead. Never accept service role.
  try {
    const payload = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role === 'anon';
  } catch { return false; }
}

let client = null;
if (url && isPublicKey(key)) {
  try {
    client = createClient(url, key, { auth: { flowType: 'pkce' } });
  } catch { /* optional integration; guest reading remains available */ }
}
const configurationError = (url || key) && !client ? 'Google sign-in configuration is incomplete or invalid.' : '';

function readGuest() {
  return Object.fromEntries(Object.entries(readingKinds).map(([kind, storageKey]) =>
    [kind, normalizeList(kind, readStored(storageKey, []))]));
}

function persistGuest(data) {
  for (const [kind, storageKey] of Object.entries(readingKinds)) storeValue(storageKey, data[kind]);
}

async function request(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function readRows(userId) {
  const rows = [];
  // Supabase's default result cap is 1000 rows. Page through larger reading lists.
  for (let offset = 0; ; offset += 500) {
    const page = await request(client.from('reading_items')
      .select('kind,item_key,payload,updated_at').eq('user_id', userId)
      .order('kind').order('item_key').range(offset, offset + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

const makeAccount = userId => ({
  userId, data: emptyReadingData(), ready: false, loading: false, error: '',
  pending: new Map(), revision: 0, flushing: null,
});

// All account state belongs to the active auth session. Anonymous data lives in
// separate browser keys and is transferred only after a successful sign-in import.
export function useReadingAccount() {
  const [guest, setGuest] = useState(readGuest);
  const guestRef = useRef(guest);
  const accountRef = useRef(null);
  const aliveRef = useRef(true);
  const authReadyRef = useRef(!client);
  const [authReady, setAuthReady] = useState(!client);
  const [user, setUser] = useState(null);
  const [cloud, setCloud] = useState(null);
  const [authError, setAuthError] = useState(configurationError);

  const active = record => aliveRef.current && accountRef.current === record;

  function publish(record) {
    if (active(record)) {
      setCloud({
        userId: record.userId,
        data: record.data,
        ready: record.ready,
        error: record.error,
        syncing: Boolean(record.loading || record.flushing || record.pending.size),
      });
    }
  }

  function updateGuest(data) {
    guestRef.current = data;
    persistGuest(data);
    setGuest(data);
  }

  const loadCloud = useCallback(async (record, migrateGuest = false) => {
    if (!active(record) || record.loading || record.pending.size || record.flushing) return;
    record.loading = true;
    record.error = '';
    const revision = record.revision;
    publish(record);
    try {
      let rows = await readRows(record.userId);
      if (!active(record) || record.revision !== revision) return;

      if (migrateGuest) {
        const snapshot = guestRef.current;
        const imports = guestImport(record.userId, snapshot);
        for (let i = 0; i < imports.length; i += 100) {
          if (!active(record)) return;
          // Existing cloud entries win; importing a guest list cannot replace or
          // delete any existing rows in the signed-in account.
          await request(client.from('reading_items').upsert(imports.slice(i, i + 100), {
            onConflict: 'user_id,kind,item_key', ignoreDuplicates: true,
          }));
        }
        if (!active(record)) return;
        if (imports.length) {
          rows = await readRows(record.userId);
          if (!active(record)) return;
          // Transfer, rather than copy, into the account after successful upload.
          // A subsequent account never receives this account's imported guest data.
          updateGuest(emptyReadingData());
        }
      }
      if (!active(record) || record.revision !== revision) return;
      record.data = cloudRowsToReadingData(rows);
      record.ready = true;
    } catch {
      if (active(record)) record.error = 'Could not load your reading data. Retry to reconnect.';
    } finally {
      record.loading = false;
      publish(record);
    }
  }, []);

  const flush = useCallback(async record => {
    if (!active(record)) return false;
    if (record.flushing) return record.flushing;
    const promise = (async () => {
      try {
        while (active(record) && record.pending.size) {
          const [mapKey, change] = record.pending.entries().next().value;
          if (change.value === null) {
            await request(client.from('reading_items').delete()
              .eq('user_id', record.userId).eq('kind', change.kind).eq('item_key', change.key));
          } else {
            await request(client.from('reading_items').upsert({
              user_id: record.userId, kind: change.kind, item_key: change.key,
              payload: change.value, updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id,kind,item_key' }));
          }
          // If the user toggled this same article again while the request ran,
          // keep the latest action queued and send it after this one completes.
          if (record.pending.get(mapKey) === change) record.pending.delete(mapKey);
        }
        if (active(record)) record.error = '';
        return active(record);
      } catch {
        if (active(record)) record.error = 'Could not sync recent changes. Retry to save them.';
        return false;
      }
    })();
    record.flushing = promise;
    publish(record);
    try { return await promise; }
    finally {
      if (record.flushing === promise) record.flushing = null;
      publish(record);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    if (!client) return () => { aliveRef.current = false; };
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      // Supabase auth callbacks must stay synchronous. Network operations are
      // started by the effect below, outside the auth client's callback lock.
      if (!aliveRef.current) return;
      const nextUser = session?.user || null;
      authReadyRef.current = true;
      setAuthReady(true);
      setUser(nextUser);
      setAuthError('');
      if (accountRef.current?.userId !== nextUser?.id) {
        const record = nextUser ? makeAccount(nextUser.id) : null;
        accountRef.current = record;
        if (record) publish(record);
        else setCloud(null);
      }
    });
    return () => { aliveRef.current = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const record = accountRef.current;
    if (user?.id === record?.userId && record && !record.ready) loadCloud(record, true);
  }, [user?.id, loadCloud]);

  useEffect(() => {
    if (!client) return;
    const refresh = () => {
      const record = accountRef.current;
      if (document.visibilityState === 'visible' && record?.ready && !record.pending.size && !record.flushing) {
        loadCloud(record);
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadCloud]);

  const setList = useCallback((kind, updater) => {
    if (!authReadyRef.current) return;
    const record = accountRef.current;
    if (!record) {
      const data = guestRef.current;
      const next = normalizeList(kind, typeof updater === 'function' ? updater(data[kind]) : updater);
      updateGuest({ ...data, [kind]: next });
      return;
    }
    // Don't treat the anonymous list as account data while loading or failing.
    if (!record.ready) return;
    const previous = record.data[kind];
    const next = normalizeList(kind, typeof updater === 'function' ? updater(previous) : updater);
    const changes = itemChanges(kind, previous, next);
    if (!changes.length) return;
    record.revision += 1;
    record.data = { ...record.data, [kind]: next };
    for (const change of changes) {
      record.pending.set(JSON.stringify([change.kind, change.key]), change);
    }
    publish(record);
    void flush(record);
  }, [flush]);

  const setBookmarks = useCallback(value => setList('bookmarks', value), [setList]);
  const setFavorites = useCallback(value => setList('favorites', value), [setList]);
  const setFavoritePublishers = useCallback(value => setList('favoritePublishers', value), [setList]);
  const setHistory = useCallback(value => setList('history', value), [setList]);

  const signIn = useCallback(async () => {
    if (!client) return;
    setAuthError('');
    try {
      await request(client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL(window.location.pathname, window.location.origin).toString() },
      }));
    } catch { setAuthError('Could not start Google sign-in. Please try again.'); }
  }, []);

  const signOut = useCallback(async () => {
    if (!client) return;
    const record = accountRef.current;
    // Explicit sign-out may not silently drop failed writes.
    if (record?.pending.size && !(await flush(record))) return;
    try {
      await request(client.auth.signOut({ scope: 'local' }));
      setAuthError('');
    } catch { setAuthError('Could not sign out. Please try again.'); }
  }, [flush]);

  const retrySync = useCallback(async () => {
    const record = accountRef.current;
    if (!record) return;
    if (!record.ready) await loadCloud(record, true);
    else if (record.pending.size) await flush(record);
    else await loadCloud(record);
  }, [flush, loadCloud]);

  const readingData = user
    ? (cloud?.userId === user.id && cloud.ready ? cloud.data : emptyReadingData())
    : guest;
  return {
    configured: Boolean(client), user,
    accountLoading: !authReady || Boolean(user && !(cloud?.userId === user.id && (cloud.ready || cloud.error))),
    syncing: Boolean(user && cloud?.userId === user.id && cloud.syncing),
    syncError: authError || (user && cloud?.userId === user.id ? cloud.error : ''),
    signIn, signOut, retrySync,
    ...readingData, setBookmarks, setFavorites, setFavoritePublishers, setHistory,
  };
}
