/* ============================================
   APNA SCHOOL - Offline-First Sync & Realtime Engine
   Local IndexedDB + Outbox Queue + Supabase Realtime
   ============================================ */

const Sync = {
    client: null,
    channel: null,
    broadcast: null,
    initialized: false,
    syncing: false,
    _syncPromise: null,
    flushTimer: null,
    retryTimer: null,
    batchDepth: 0,
    pullInProgress: false,
    _initPromise: null,
    _status: { state: 'idle', pending: 0, online: typeof navigator !== 'undefined' ? navigator.onLine : true, lastSyncAt: null, error: null },

    getStoreMap() {
        return (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.storeToTable) || {};
    },

    getTableName(storeName) {
        return this.getStoreMap()[storeName] || null;
    },

    getStoreName(tableName) {
        const map = this.getStoreMap();
        for (const [store, tbl] of Object.entries(map)) {
            if (tbl === tableName) return store;
        }
        return null;
    },

    getRecordId(storeName, data) {
        if (!data) return null;
        return storeName === 'settings' ? data.key : data.id;
    },

    getClient() {
        if (this.client) return this.client;
        const cfg = window.SUPABASE_CONFIG;
        if (!cfg || !cfg.url || !cfg.anonKey) return null;
        if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;

        this.client = window.supabase.createClient(cfg.url, cfg.anonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
            realtime: { params: { eventsPerSecond: 10 } }
        });
        return this.client;
    },

    isOnline() {
        return typeof navigator === 'undefined' ? true : navigator.onLine;
    },

    async init() {
        if (this.initialized) return;
        if (this._initPromise) return this._initPromise;

        this._initPromise = (async () => {
            await DB.ready();
            this.initialized = true;

            if (typeof BroadcastChannel !== 'undefined' && !this.broadcast) {
                this.broadcast = new BroadcastChannel('apna_school_sync');
                this.broadcast.onmessage = (event) => {
                    const msg = event?.data;
                    if (!msg) return;
                    if (msg.type === 'reset') {
                        this.handleRemoteResetRedirect();
                    } else if (msg.type === 'mutation') {
                        this.refreshPendingCount().catch(() => {});
                        this.emitSyncEvent(msg.op, msg.storeName, msg.recordId, null, true);
                    }
                };
            }

            if (typeof window !== 'undefined') {
                window.addEventListener('online', () => {
                    this._updateStatus({ online: true, error: null });
                    this.connectRealtime();
                    this.syncNow();
                });

                window.addEventListener('offline', () => {
                    this.disconnectRealtime();
                    this._updateStatus({ online: false, state: 'offline' });
                });

                this.ensureStatusBadge();
            }

            await this.refreshPendingCount();

            if (this.isOnline()) {
                this.connectRealtime();
                await this.syncNow();
            } else {
                this._updateStatus({ online: false, state: 'offline' });
            }

            if (typeof setInterval !== 'undefined') {
                this.retryTimer = setInterval(() => {
                    if (this.isOnline() && !this.syncing) {
                        this.flushQueue().catch(() => {});
                    }
                }, 15000);
            }
        })();

        return this._initPromise;
    },

    async runBatch(fn) {
        this.batchDepth++;
        try {
            return await fn();
        } finally {
            this.batchDepth = Math.max(0, this.batchDepth - 1);
            if (this.batchDepth === 0) {
                await this.refreshPendingCount();
                this.scheduleFlush(50);
            }
        }
    },

    async enqueue(storeName, op, recordId, data = null, timestamp = null) {
        if (!this.getTableName(storeName) || !recordId) return;

        const now = timestamp || new Date().toISOString();
        const key = `${storeName}::${recordId}`;
        const existing = await DB._getInternal('_syncQueue', key);

        if (existing && Date.parse(existing.updatedAt) > Date.parse(now)) {
            return;
        }

        const item = {
            id: key,
            storeName,
            table: this.getTableName(storeName),
            recordId: String(recordId),
            op,
            data: op === 'delete'
                ? (storeName === 'settings' ? { key: String(recordId) } : { id: String(recordId) })
                : JSON.parse(JSON.stringify(data)),
            updatedAt: now,
            deletedAt: op === 'delete' ? now : null,
            queuedAt: new Date().toISOString()
        };

        await DB._putInternal('_syncQueue', item);
        await this.refreshPendingCount();

        if (this.broadcast) {
            this.broadcast.postMessage({ type: 'mutation', op, storeName, recordId: String(recordId) });
        }

        if (this.batchDepth === 0) {
            this.scheduleFlush(250);
        }
    },

    scheduleFlush(delayMs = 250) {
        if (this.flushTimer) clearTimeout(this.flushTimer);
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            if (this.isOnline()) {
                this.flushQueue().catch(() => {});
            }
        }, delayMs);
    },

    async refreshPendingCount() {
        try {
            const count = await DB._countInternal('_syncQueue');
            this._updateStatus({ pending: count });
            return count;
        } catch {
            return 0;
        }
    },

    // Coalesce concurrent syncNow() calls so callers (like login.html) always await the active sync
    async syncNow() {
        if (!this.isOnline()) {
            this._updateStatus({ online: false, state: 'offline' });
            return { synced: false, reason: 'offline' };
        }
        const client = this.getClient();
        if (!client) {
            this._updateStatus({ state: 'error', error: 'Supabase SDK unavailable' });
            return { synced: false, reason: 'no-client' };
        }
        if (this._syncPromise) {
            return this._syncPromise;
        }

        this.syncing = true;
        this._updateStatus({ online: true, state: 'syncing', error: null });

        this._syncPromise = (async () => {
            try {
                await this.processPendingReset(client);
                await this.checkRemoteResetEpoch(client);
                await this.flushQueue(client);
                await this.pullChanges(client);

                const pending = await this.refreshPendingCount();
                this._updateStatus({
                    state: pending > 0 ? 'pending' : 'synced',
                    pending,
                    lastSyncAt: new Date().toISOString(),
                    error: null
                });
                return { synced: true, pending };
            } catch (error) {
                console.warn('Supabase sync failed (will retry when online):', error?.message || error);
                const pending = await this.refreshPendingCount();
                this._updateStatus({
                    state: this.isOnline() ? 'error' : 'offline',
                    pending,
                    error: error?.message || 'Sync error'
                });
                return { synced: false, error: error?.message || String(error) };
            } finally {
                this.syncing = false;
                this._syncPromise = null;
            }
        })();

        return this._syncPromise;
    },

    async processPendingReset(clientOverride = null) {
        const client = clientOverride || this.getClient();
        if (!client || !this.isOnline()) return false;

        const pendingReset = await DB._getInternal('_syncMeta', 'pendingReset');
        if (!pendingReset || !pendingReset.value) return false;

        const { data: newEpoch, error } = await client.rpc('reset_all_data');
        if (error) throw error;

        await DB._putInternal('_syncMeta', { key: 'pendingReset', value: false, updatedAt: new Date().toISOString() });
        if (typeof newEpoch === 'number') {
            await DB._putInternal('_syncMeta', { key: 'resetEpoch', value: newEpoch, updatedAt: new Date().toISOString() });
        }
        await DB._putInternal('_syncMeta', { key: 'lastPullAt', value: null });
        return true;
    },

    async resetRemoteAndLocal() {
        await DB.ready();

        await DB._clearAllLocalData();
        await DB._clearInternal('_syncQueue');

        const client = this.getClient();
        if (client && this.isOnline()) {
            try {
                const { data: newEpoch, error } = await client.rpc('reset_all_data');
                if (error) throw error;
                await DB._putInternal('_syncMeta', { key: 'pendingReset', value: false, updatedAt: new Date().toISOString() });
                if (typeof newEpoch === 'number') {
                    await DB._putInternal('_syncMeta', { key: 'resetEpoch', value: newEpoch, updatedAt: new Date().toISOString() });
                }
                await DB._putInternal('_syncMeta', { key: 'lastPullAt', value: null });
                await this.refreshPendingCount();
                this._updateStatus({ state: 'synced', pending: 0, lastSyncAt: new Date().toISOString(), error: null });
                if (this.broadcast) this.broadcast.postMessage({ type: 'reset' });
                this.emitSyncEvent('reset', '*', null);
                return { localCleared: true, remoteCleared: true };
            } catch (err) {
                await DB._putInternal('_syncMeta', { key: 'pendingReset', value: true, updatedAt: new Date().toISOString() });
                await this.refreshPendingCount();
                this._updateStatus({ state: 'pending', error: err?.message || 'Pending remote reset' });
                if (this.broadcast) this.broadcast.postMessage({ type: 'reset' });
                this.emitSyncEvent('reset', '*', null);
                return { localCleared: true, remoteCleared: false, queued: true, error: err?.message };
            }
        }

        await DB._putInternal('_syncMeta', { key: 'pendingReset', value: true, updatedAt: new Date().toISOString() });
        await this.refreshPendingCount();
        this._updateStatus({ state: 'offline', error: null });
        if (this.broadcast) this.broadcast.postMessage({ type: 'reset' });
        this.emitSyncEvent('reset', '*', null);
        return { localCleared: true, remoteCleared: false, queued: true };
    },

    handleRemoteResetRedirect() {
        if (typeof sessionStorage !== 'undefined' && window.Auth?.SESSION_KEY) {
            const wasLoggedIn = Boolean(sessionStorage.getItem(window.Auth.SESSION_KEY));
            sessionStorage.removeItem(window.Auth.SESSION_KEY);
            if (wasLoggedIn && typeof window !== 'undefined' && !window.location.pathname.endsWith('login.html')) {
                window.location.href = 'login.html?reset=1';
                return;
            }
        }
        this.emitSyncEvent('reset', '*', null);
    },

    async checkRemoteResetEpoch(clientOverride = null) {
        const client = clientOverride || this.getClient();
        if (!client || !this.isOnline()) return;

        const { data, error } = await client
            .from('sync_meta')
            .select('reset_epoch')
            .eq('id', 'global')
            .maybeSingle();

        if (error || !data) return;

        const remoteEpoch = Number(data.reset_epoch || 0);
        const localMeta = await DB._getInternal('_syncMeta', 'resetEpoch');
        const localEpoch = localMeta ? Number(localMeta.value || 0) : null;

        if (localEpoch === null) {
            await DB._putInternal('_syncMeta', { key: 'resetEpoch', value: remoteEpoch, updatedAt: new Date().toISOString() });
            return;
        }

        if (remoteEpoch > localEpoch) {
            console.log(`🔄 Remote reset detected (epoch ${localEpoch} -> ${remoteEpoch}). Clearing local cache...`);
            await DB._clearAllLocalData();
            await DB._clearInternal('_syncQueue');
            await DB._putInternal('_syncMeta', { key: 'resetEpoch', value: remoteEpoch, updatedAt: new Date().toISOString() });
            await DB._putInternal('_syncMeta', { key: 'lastPullAt', value: null });
            await this.refreshPendingCount();
            this.handleRemoteResetRedirect();
        }
    },

    async flushQueue(clientOverride = null) {
        if (!this.isOnline()) {
            this._updateStatus({ online: false, state: 'offline' });
            return { pushed: 0 };
        }
        const client = clientOverride || this.getClient();
        if (!client) return { pushed: 0 };

        await this.processPendingReset(client);

        const queue = await DB._getAllInternal('_syncQueue');
        if (!queue || queue.length === 0) {
            await this.refreshPendingCount();
            return { pushed: 0 };
        }

        queue.sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));

        const BATCH_SIZE = 150;
        let pushed = 0;

        for (let i = 0; i < queue.length; i += BATCH_SIZE) {
            const batch = queue.slice(i, i + BATCH_SIZE);
            const payload = batch.map(item => ({
                table: item.table,
                id: item.recordId,
                data: item.data,
                updated_at: item.updatedAt,
                deleted_at: item.deletedAt
            }));

            const { error } = await client.rpc('sync_push_batch', { items: payload });
            if (error) throw error;

            for (const item of batch) {
                const latest = await DB._getInternal('_syncQueue', item.id);
                if (latest && latest.updatedAt === item.updatedAt && latest.op === item.op) {
                    await DB._deleteInternal('_syncQueue', item.id);
                }
            }
            pushed += batch.length;
        }

        const pending = await this.refreshPendingCount();
        this._updateStatus({
            state: pending > 0 ? 'pending' : 'synced',
            pending,
            lastSyncAt: new Date().toISOString(),
            error: null
        });
        return { pushed };
    },

    async pullAll() {
        return this.pullChanges(null, true);
    },

    async pullChanges(clientOverride = null, forceFull = false) {
        if (!this.isOnline()) return { pulled: 0 };
        const client = clientOverride || this.getClient();
        if (!client) return { pulled: 0 };
        if (this.pullInProgress) return { pulled: 0 };

        this.pullInProgress = true;
        try {
            await this.checkRemoteResetEpoch(client);

            const lastPullMeta = forceFull ? null : await DB._getInternal('_syncMeta', 'lastPullAt');
            // 30s overlap protects against client/server clock skew without missing updates
            const since = lastPullMeta?.value
                ? new Date(Math.max(0, Date.parse(lastPullMeta.value) - 30000)).toISOString()
                : null;

            let maxUpdatedAt = lastPullMeta?.value || null;
            let pulled = 0;
            const changedStores = new Set();
            const PAGE_SIZE = 1000;

            for (const [storeName, tableName] of Object.entries(this.getStoreMap())) {
                let offset = 0;
                while (true) {
                    let query = client
                        .from(tableName)
                        .select('id, data, updated_at, deleted_at')
                        .order('updated_at', { ascending: true })
                        .range(offset, offset + PAGE_SIZE - 1);

                    if (since) {
                        query = query.gte('updated_at', since);
                    }

                    const { data: rows, error } = await query;
                    if (error) throw error;
                    if (!rows || rows.length === 0) break;

                    for (const row of rows) {
                        const applied = await this.applyRemoteRow(storeName, row, false);
                        if (applied) {
                            pulled++;
                            changedStores.add(storeName);
                        }
                        if (!maxUpdatedAt || Date.parse(row.updated_at) > Date.parse(maxUpdatedAt)) {
                            maxUpdatedAt = row.updated_at;
                        }
                    }

                    if (rows.length < PAGE_SIZE) break;
                    offset += PAGE_SIZE;
                }
            }

            if (maxUpdatedAt) {
                await DB._putInternal('_syncMeta', { key: 'lastPullAt', value: maxUpdatedAt });
            }

            if (pulled > 0) {
                for (const storeName of changedStores) {
                    this.emitSyncEvent('pull', storeName, null);
                }
            }

            return { pulled };
        } finally {
            this.pullInProgress = false;
        }
    },

    async applyRemoteRow(storeName, row, emit = true) {
        if (!row || !row.id) return false;

        const recordId = String(row.id);
        const queueKey = `${storeName}::${recordId}`;
        const pending = await DB._getInternal('_syncQueue', queueKey);
        const remoteUpdatedMs = Date.parse(row.updated_at || 0);

        if (pending && Date.parse(pending.updatedAt) > remoteUpdatedMs) {
            return false;
        }

        if (row.deleted_at) {
            const existing = await DB._getInternal(storeName, recordId);
            if (pending) {
                await DB._deleteInternal('_syncQueue', queueKey);
                await this.refreshPendingCount();
            }
            if (existing) {
                await DB._deleteInternal(storeName, recordId);
                if (emit) this.emitSyncEvent('delete', storeName, recordId);
                return true;
            }
            return false;
        }

        const local = await DB._getInternal(storeName, recordId);
        const localUpdatedMs = local?.updatedAt ? Date.parse(local.updatedAt) : 0;

        if (!local || remoteUpdatedMs > localUpdatedMs) {
            const record = { ...(row.data || {}) };
            if (storeName === 'settings') {
                record.key = record.key || recordId;
            } else {
                record.id = record.id || recordId;
            }
            record.updatedAt = row.updated_at || record.updatedAt || new Date().toISOString();

            await DB._putInternal(storeName, record);
            if (pending) {
                await DB._deleteInternal('_syncQueue', queueKey);
                await this.refreshPendingCount();
            }
            if (emit) this.emitSyncEvent('upsert', storeName, recordId, record);
            return true;
        }

        return false;
    },

    disconnectRealtime() {
        if (this.channel) {
            try {
                if (this.client && typeof this.client.removeChannel === 'function') {
                    this.client.removeChannel(this.channel);
                } else if (typeof this.channel.unsubscribe === 'function') {
                    this.channel.unsubscribe();
                }
            } catch {
                // ignore cleanup errors
            }
            this.channel = null;
        }
    },

    connectRealtime() {
        const client = this.getClient();
        if (!client || !this.isOnline() || this.channel) return;

        const channel = client.channel('apna-school-realtime');

        channel.on('postgres_changes', { event: '*', schema: 'public' }, async (payload) => {
            try {
                const tableName = payload.table;
                if (tableName === 'sync_meta') {
                    await this.checkRemoteResetEpoch(client);
                    return;
                }

                const storeName = this.getStoreName(tableName);
                if (!storeName) return;

                if (payload.eventType === 'DELETE' && payload.old?.id) {
                    const id = String(payload.old.id);
                    const existing = await DB._getInternal(storeName, id);
                    if (existing) {
                        await DB._deleteInternal(storeName, id);
                        this.emitSyncEvent('delete', storeName, id);
                    }
                    return;
                }

                if (payload.new) {
                    await this.applyRemoteRow(storeName, payload.new, true);
                }
            } catch (err) {
                console.warn('Realtime payload handling error:', err);
            }
        });

        channel.subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                console.log('⚡ Supabase Realtime connected');
                this._updateStatus({ online: true });
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                console.warn('Realtime channel status:', status);
            }
        });

        this.channel = channel;
    },

    emitSyncEvent(op, storeName, recordId, record = null) {
        if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
        window.dispatchEvent(new CustomEvent('apna:sync-updated', {
            detail: { op, storeName, recordId, record }
        }));
    },

    _updateStatus(patch) {
        this._status = { ...this._status, ...patch };
        if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
            window.dispatchEvent(new CustomEvent('apna:sync-status', { detail: { ...this._status } }));
        }
        this.renderStatusBadge();
    },

    ensureStatusBadge() {
        if (typeof document === 'undefined' || document.getElementById('apnaSyncBadge')) return;
        const badge = document.createElement('div');
        badge.id = 'apnaSyncBadge';
        badge.title = 'Click to sync now';
        badge.style.cssText = [
            'position: fixed',
            'bottom: 14px',
            'left: 14px',
            'z-index: 9999',
            'padding: 6px 12px',
            'border-radius: 999px',
            'font-size: 12px',
            'font-weight: 600',
            'font-family: Inter, system-ui, sans-serif',
            'backdrop-filter: blur(12px)',
            'background: rgba(15, 23, 42, 0.85)',
            'color: #fff',
            'border: 1px solid rgba(255,255,255,0.18)',
            'box-shadow: 0 4px 16px rgba(0,0,0,0.2)',
            'cursor: pointer',
            'display: inline-flex',
            'align-items: center',
            'gap: 6px',
            'user-select: none'
        ].join(';');
        badge.onclick = () => this.syncNow();
        document.body.appendChild(badge);
        this.renderStatusBadge();
    },

    renderStatusBadge() {
        if (typeof document === 'undefined') return;
        const badge = document.getElementById('apnaSyncBadge');
        if (!badge) return;

        const { online, state, pending } = this._status;
        if (!online || state === 'offline') {
            badge.textContent = pending > 0 ? `🟡 Offline (${pending} queued)` : '🟡 Offline (Local)';
            badge.style.borderColor = 'rgba(255, 184, 77, 0.6)';
        } else if (state === 'syncing') {
            badge.textContent = '🔄 Syncing...';
            badge.style.borderColor = 'rgba(77, 227, 255, 0.6)';
        } else if (pending > 0 || state === 'pending') {
            badge.textContent = `🟠 Syncing (${pending} pending)`;
            badge.style.borderColor = 'rgba(255, 184, 77, 0.6)';
        } else if (state === 'error') {
            badge.textContent = '⚠️ Sync retry';
            badge.style.borderColor = 'rgba(255, 90, 90, 0.6)';
        } else {
            badge.textContent = '🟢 Realtime Synced';
            badge.style.borderColor = 'rgba(0, 217, 165, 0.5)';
        }
    }
};

window.Sync = Sync;
