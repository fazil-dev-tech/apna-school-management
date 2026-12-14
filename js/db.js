/* ============================================
   APNA SCHOOL - Enterprise IndexedDB Wrapper
   Offline-First Local Storage + Supabase Sync
   Version 3.0 - Offline-First Realtime Edition
   ============================================ */

const DB = {
  name: 'ApnaSchoolDB',
  version: 3, // Upgraded version for offline sync queue & metadata
  db: null,
  _readyPromise: null,

  // Store definitions
  stores: {
    // Core user management
    users: { keyPath: 'id', indexes: ['username', 'role', 'linkedId'] },

    // Academic structure
    academicYears: { keyPath: 'id', indexes: ['year', 'isCurrent'] },
    classes: { keyPath: 'id', indexes: ['name', 'academicYearId'] },
    sections: { keyPath: 'id', indexes: ['name', 'classId'] },

    // People
    students: { keyPath: 'id', indexes: ['rollNo', 'classId', 'sectionId', 'name', 'academicYearId'] },
    faculty: { keyPath: 'id', indexes: ['email', 'name', 'department'] },

    // Dynamic subjects (faculty-driven)
    subjects: { keyPath: 'id', indexes: ['name', 'code', 'facultyId', 'classId'] },
    subjectAssignments: { keyPath: 'id', indexes: ['subjectId', 'facultyId', 'classId', 'sectionId', 'academicYearId'] },

    // Assessments and marks
    assessmentTypes: { keyPath: 'id', indexes: ['name', 'subjectId', 'maxMarks'] },
    marks: { keyPath: 'id', indexes: ['studentId', 'subjectId', 'assessmentId', 'academicYearId'] },
    marksHistory: { keyPath: 'id', indexes: ['marksId', 'modifiedBy', 'modifiedAt'] },

    // Attendance
    attendance: { keyPath: 'id', indexes: ['studentId', 'date', 'classId', 'sectionId'] },

    // Finance
    feeStructure: { keyPath: 'id', indexes: ['classId', 'academicYearId', 'feeType'] },
    fees: { keyPath: 'id', indexes: ['studentId', 'status', 'dueDate', 'academicYearId'] },
    feeReceipts: { keyPath: 'id', indexes: ['receiptNumber', 'studentId', 'feeId', 'date', 'status'] },

    // Communication
    circulars: { keyPath: 'id', indexes: ['type', 'priority', 'publishedAt', 'expiresAt', 'targetRoles'] },
    notifications: { keyPath: 'id', indexes: ['userId', 'type', 'isRead', 'createdAt'] },

    // Scheduling
    timetable: { keyPath: 'id', indexes: ['classId', 'sectionId', 'day', 'academicYearId'] },

    // System
    settings: { keyPath: 'key' },
    auditLog: { keyPath: 'id', indexes: ['action', 'userId', 'entityType', 'entityId', 'timestamp'] },

    // Templates
    pdfTemplates: { keyPath: 'id', indexes: ['type', 'name'] },

    // Internal Offline Sync Stores
    _syncQueue: { keyPath: 'id', indexes: ['storeName', 'recordId', 'updatedAt'] },
    _syncMeta: { keyPath: 'key' }
  },

  isInternalStore(storeName) {
    return storeName === '_syncQueue' || storeName === '_syncMeta';
  },

  dataStoreNames() {
    return Object.keys(this.stores).filter(name => !this.isInternalStore(name));
  },

  // Initialize database
  async ready() {
    if (this.db) return this.db;
    if (this._readyPromise) return this._readyPromise;

    this._readyPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, this.version);

      request.onerror = () => {
        this._readyPromise = null;
        console.error('Database error:', request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        console.log('✅ Enterprise Database connected (v3.0 Offline-First)');
        resolve(this.db);

        if (typeof window !== 'undefined' && window.Sync && !window.Sync.initialized) {
          window.Sync.init().catch(err => console.warn('Sync init warning:', err));
        }
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        console.log('🔄 Upgrading to Offline-First Sync database schema...');

        Object.entries(this.stores).forEach(([storeName, config]) => {
          if (!db.objectStoreNames.contains(storeName)) {
            const store = db.createObjectStore(storeName, { keyPath: config.keyPath });

            if (config.indexes) {
              config.indexes.forEach(indexName => {
                store.createIndex(indexName, indexName, { unique: false });
              });
            }
            console.log(`  ✓ Created store: ${storeName}`);
          }
        });
      };
    });

    return this._readyPromise;
  },

  // Internal IndexedDB helpers (bypass sync queue to prevent remote echo loops)
  async _getInternal(storeName, id) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async _getAllInternal(storeName) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  async _putInternal(storeName, data) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(data);
      request.onsuccess = () => resolve(data);
      request.onerror = () => reject(request.error);
    });
  },

  async _deleteInternal(storeName, id) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  },

  async _clearInternal(storeName) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  },

  async _countInternal(storeName) {
    await this.ready();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async _clearAllLocalData() {
    for (const storeName of this.dataStoreNames()) {
      await this._clearInternal(storeName);
    }
  },

  // Add a record with audit logging and offline sync queue
  async add(storeName, data, userId = null) {
    await this.ready();

    const record = { ...data };
    if (!record.id && storeName !== 'settings') {
      record.id = this.generateId(storeName);
    }

    const now = new Date().toISOString();
    record.createdAt = record.createdAt || now;
    record.updatedAt = now;
    record.createdBy = record.createdBy || userId;

    await new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.add(record);

      request.onsuccess = () => resolve(record);
      request.onerror = () => {
        console.error(`❌ Error adding to ${storeName}:`, request.error);
        reject(request.error);
      };
    });

    const recordId = storeName === 'settings' ? record.key : record.id;

    if (userId && ['students', 'faculty', 'marks', 'fees', 'feeReceipts'].includes(storeName)) {
      await this.logAudit('CREATE', userId, storeName, recordId, null, record);
    }

    if (!this.isInternalStore(storeName) && typeof window !== 'undefined' && window.Sync) {
      await window.Sync.enqueue(storeName, 'upsert', recordId, record, record.updatedAt);
    }

    return record;
  },

  // Get a record by ID
  async get(storeName, id) {
    return this._getInternal(storeName, id);
  },

  // Get all records from a store
  async getAll(storeName) {
    return this._getAllInternal(storeName);
  },

  // Get records by index
  async getByIndex(storeName, indexName, value) {
    await this.ready();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const index = store.index(indexName);
      const request = index.getAll(value);

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  // Query with multiple conditions
  async query(storeName, conditions = {}) {
    const all = await this.getAll(storeName);
    return all.filter(item => {
      return Object.entries(conditions).every(([key, value]) => {
        if (Array.isArray(value)) {
          return value.includes(item[key]);
        }
        return item[key] === value;
      });
    });
  },

  // Update a record with audit logging and offline sync queue
  async update(storeName, data, userId = null) {
    await this.ready();

    const recordId = storeName === 'settings' ? data.key : data.id;
    const oldData = userId ? await this.get(storeName, recordId) : null;
    const record = { ...data };
    record.updatedAt = new Date().toISOString();
    record.updatedBy = record.updatedBy || userId;

    await this._putInternal(storeName, record);

    if (userId && oldData && ['students', 'faculty', 'marks', 'fees'].includes(storeName)) {
      await this.logAudit('UPDATE', userId, storeName, recordId, oldData, record);
    }

    if (!this.isInternalStore(storeName) && typeof window !== 'undefined' && window.Sync) {
      await window.Sync.enqueue(storeName, 'upsert', recordId, record, record.updatedAt);
    }

    return record;
  },

  // Delete a record with audit logging and offline delete tombstone
  async delete(storeName, id, userId = null) {
    await this.ready();

    const oldData = userId ? await this.get(storeName, id) : null;
    await this._deleteInternal(storeName, id);

    if (userId && oldData) {
      await this.logAudit('DELETE', userId, storeName, id, oldData, null);
    }

    if (!this.isInternalStore(storeName) && typeof window !== 'undefined' && window.Sync) {
      await window.Sync.enqueue(storeName, 'delete', id, null, new Date().toISOString());
    }

    return true;
  },

  // Cascade delete related records
  async cascadeDelete(storeName, id, relations = [], userId = null) {
    for (const relation of relations) {
      const related = await this.getByIndex(relation.store, relation.foreignKey, id);
      for (const item of related) {
        await this.delete(relation.store, item.id, userId);
      }
    }
    return this.delete(storeName, id, userId);
  },

  // Log audit trail
  async logAudit(action, userId, entityType, entityId, oldData, newData) {
    try {
      const auditEntry = {
        id: this.generateId('audit'),
        action,
        userId,
        entityType,
        entityId,
        oldData: oldData ? JSON.stringify(oldData) : null,
        newData: newData ? JSON.stringify(newData) : null,
        timestamp: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ipAddress: 'client'
      };

      await this._putInternal('auditLog', auditEntry);
      if (typeof window !== 'undefined' && window.Sync) {
        await window.Sync.enqueue('auditLog', 'upsert', auditEntry.id, auditEntry, auditEntry.updatedAt);
      }
    } catch (e) {
      console.warn('Audit logging failed:', e);
    }
  },

  // Get audit history for an entity
  async getAuditHistory(entityType, entityId) {
    const all = await this.getAll('auditLog');
    return all
      .filter(log => log.entityType === entityType && log.entityId === entityId)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  },

  // Clear all records in a store
  async clear(storeName) {
    await this.ready();
    if (!this.isInternalStore(storeName) && typeof window !== 'undefined' && window.Sync) {
      const existing = await this.getAll(storeName);
      await this._clearInternal(storeName);
      const now = new Date().toISOString();
      await window.Sync.runBatch(async () => {
        for (const item of existing) {
          const id = storeName === 'settings' ? item.key : item.id;
          if (id) await window.Sync.enqueue(storeName, 'delete', id, null, now);
        }
      });
      return true;
    }
    return this._clearInternal(storeName);
  },

  // Clear all stores (local IndexedDB + Supabase remote reset)
  async clearAll(options = { remote: true }) {
    await this.ready();

    if (options?.remote !== false && typeof window !== 'undefined' && window.Sync) {
      return await window.Sync.resetRemoteAndLocal();
    }

    await this._clearAllLocalData();
    await this._clearInternal('_syncQueue');
    console.log('✅ All local stores cleared');
    return { localCleared: true, remoteCleared: false };
  },

  // Count records in a store
  async count(storeName) {
    return this._countInternal(storeName);
  },

  // Generate unique ID with prefix
  generateId(prefix = 'id') {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `${prefix}_${timestamp}_${random}`;
  },

  // Generate receipt number (SCH/YYYY/NNNNNN)
  async generateReceiptNumber() {
    const year = new Date().getFullYear();
    const receipts = await this.getAll('feeReceipts');
    const yearReceipts = receipts.filter(r => r.receiptNumber && r.receiptNumber.includes(`/${year}/`));
    const nextNum = (yearReceipts.length + 1).toString().padStart(6, '0');
    return `SCH/${year}/${nextNum}`;
  },

  // Export all data
  async exportAll() {
    await this.ready();

    const data = {};
    for (const storeName of this.dataStoreNames()) {
      data[storeName] = await this.getAll(storeName);
    }
    data._exportedAt = new Date().toISOString();
    data._version = this.version;
    return data;
  },

  // Import data
  async importAll(data) {
    await this.ready();

    const runImport = async () => {
      for (const [storeName, records] of Object.entries(data)) {
        if (this.stores[storeName] && !this.isInternalStore(storeName) && Array.isArray(records)) {
          for (const record of records) {
            await this.update(storeName, record);
          }
        }
      }
    };

    if (typeof window !== 'undefined' && window.Sync) {
      await window.Sync.runBatch(runImport);
    } else {
      await runImport();
    }
    console.log('✅ Data imported successfully');
  },

  // Get statistics
  async getStats() {
    await this.ready();

    const stats = {};
    for (const storeName of this.dataStoreNames()) {
      stats[storeName] = await this.count(storeName);
    }
    return stats;
  },

  // Get current academic year
  async getCurrentAcademicYear() {
    const years = await this.getAll('academicYears');
    return years.find(y => y.isCurrent) || years[0];
  },

  // Validate referential integrity
  async validateReference(storeName, id) {
    const record = await this.get(storeName, id);
    return !!record;
  }
};

// Initialize database on load
document.addEventListener('DOMContentLoaded', () => {
  DB.ready().catch(console.error);
});

// Make available globally
window.DB = DB;
