import { openDB } from 'idb';

const DB_NAME = 'smart_invoice_auditor_db';
const DB_VERSION = 2;
const REQUIRED_STORES = ['projects', 'documents', 'fileBlobs'];

let dbPromise = null;

function ensureStores(db) {
  if (!db.objectStoreNames.contains('projects')) {
    const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
    projectStore.createIndex('createdAt', 'createdAt');
  }
  if (!db.objectStoreNames.contains('documents')) {
    const docStore = db.createObjectStore('documents', { keyPath: 'id' });
    docStore.createIndex('projectId', 'projectId');
    docStore.createIndex('fileHash', 'fileHash');
    docStore.createIndex('auditStatus', 'auditStatus');
    docStore.createIndex('createdAt', 'createdAt');
  }
  if (!db.objectStoreNames.contains('fileBlobs')) {
    db.createObjectStore('fileBlobs', { keyPath: 'id' });
  }
}

async function openSafeDb() {
  try {
    return await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        ensureStores(db);
      },
    });
  } catch (err) {
    if (err?.name !== 'VersionError') {
      throw err;
    }
    // Browser already has a higher IndexedDB version (e.g. v2 or v3): open at its current version
    const existing = await openDB(DB_NAME);
    const missingStore = REQUIRED_STORES.some(
      (name) => !existing.objectStoreNames.contains(name)
    );
    if (!missingStore) {
      return existing;
    }
    const nextVersion = existing.version + 1;
    existing.close();
    return openDB(DB_NAME, nextVersion, {
      upgrade(db) {
        ensureStores(db);
      },
    });
  }
}

export function getDb() {
  if (!dbPromise) {
    dbPromise = openSafeDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

// Projects CRUD
export async function dbGetAllProjects() {
  const db = await getDb();
  return db.getAll('projects');
}

export async function dbPutProject(project) {
  const db = await getDb();
  return db.put('projects', project);
}

export async function dbDeleteProject(projectId) {
  const db = await getDb();
  return db.delete('projects', projectId);
}

// Documents CRUD
export async function dbGetAllDocuments() {
  const db = await getDb();
  return db.getAll('documents');
}

export async function dbPutDocument(doc) {
  const db = await getDb();
  return db.put('documents', doc);
}

export async function dbPutManyDocuments(docs) {
  const db = await getDb();
  const tx = db.transaction('documents', 'readwrite');
  for (const doc of docs) {
    tx.store.put(doc);
  }
  await tx.done;
}

export async function dbDeleteDocument(docId) {
  const db = await getDb();
  const tx = db.transaction(['documents', 'fileBlobs'], 'readwrite');
  tx.objectStore('documents').delete(docId);
  tx.objectStore('fileBlobs').delete(docId);
  await tx.done;
}

// File blobs CRUD
export async function dbPutFileBlob(record) {
  const db = await getDb();
  return db.put('fileBlobs', record);
}

export async function dbGetFileBlob(docId) {
  const db = await getDb();
  return db.get('fileBlobs', docId);
}

export async function dbGetAllFileBlobs() {
  const db = await getDb();
  return db.getAll('fileBlobs');
}

export async function dbDeleteFileBlob(id) {
  const db = await getDb();
  return db.delete('fileBlobs', id);
}

// Clear & Restore
export async function dbClearAll() {
  const db = await getDb();
  const tx = db.transaction(['projects', 'documents', 'fileBlobs'], 'readwrite');
  await Promise.all([
    tx.objectStore('projects').clear(),
    tx.objectStore('documents').clear(),
    tx.objectStore('fileBlobs').clear(),
  ]);
  await tx.done;
}

export async function dbRestoreBackup({ projects = [], documents = [], fileBlobs = [] }) {
  const db = await getDb();
  const tx = db.transaction(['projects', 'documents', 'fileBlobs'], 'readwrite');
  await Promise.all([
    tx.objectStore('projects').clear(),
    tx.objectStore('documents').clear(),
    tx.objectStore('fileBlobs').clear(),
  ]);
  for (const p of projects) tx.objectStore('projects').put(p);
  for (const d of documents) tx.objectStore('documents').put(d);
  for (const b of fileBlobs) tx.objectStore('fileBlobs').put(b);
  await tx.done;
}
