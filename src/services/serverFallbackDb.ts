import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { PRODUCTS as BUNDLED_PRODUCTS } from '../constants/data';
import {
  DEFAULT_RETAIL_PINCODES,
  DEFAULT_PAN_INDIA_WHOLESALE_ZONE,
} from '../constants/deliveryAreas';
import {
  syncDocumentToSupabase,
  deleteDocumentFromSupabase,
  fetchAllDocumentsFromSupabase,
  getSupabaseConfig,
} from './supabaseBridge';

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), '.server-data');
const BUNDLED_JSON_FILE = path.join(BUNDLED_DATA_DIR, 'store-db.json');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? '/tmp/.server-data' : BUNDLED_DATA_DIR;
const SQLITE_DB_FILE = path.join(DATA_DIR, 'jiyoo-store.db');
const FALLBACK_JSON_FILE = path.join(DATA_DIR, 'store-db.json');

type CollectionStore = Record<string, Record<string, any>>;

interface SqliteStatement {
  get(...params: any[]): any;
  all(...params: any[]): any[];
  run(...params: any[]): any;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

let sqliteDb: SqliteDatabase | null = null;
let stmtGetDoc: SqliteStatement | null = null;
let stmtGetCol: SqliteStatement | null = null;
let stmtUpsertDoc: SqliteStatement | null = null;
let stmtDeleteDoc: SqliteStatement | null = null;
let stmtCountAll: SqliteStatement | null = null;
let stmtListCollections: SqliteStatement | null = null;
let stmtSelectAll: SqliteStatement | null = null;

// Fallback JSON mirror (used ONLY if node:sqlite is unavailable in the runtime)
let jsonStore: Record<string, CollectionStore> = {};
let initialized = false;
let activeEngine: 'sqlite-wal' | 'json-atomic' = 'json-atomic';

function loadNodeSqliteModule(): { DatabaseSync: new (filePath: string) => SqliteDatabase } | null {
  try {
    const req = typeof require === 'function' ? require : createRequire(import.meta.url);
    const mod = req('node:sqlite');
    if (mod && typeof mod.DatabaseSync === 'function') {
      return mod;
    }
  } catch {
    // Runtime does not provide node:sqlite; fall back to atomic JSON persistence
  }
  return null;
}

function getByPath(obj: any, fieldPath: string, docId?: string): any {
  if (fieldPath === '__name__') return docId;
  if (!obj || typeof obj !== 'object') return undefined;
  if (fieldPath in obj) return obj[fieldPath];
  const parts = fieldPath.split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function sanitizeTransforms(val: any, prevVal?: any): any {
  if (val == null || typeof val !== 'object') return val;
  const ctorName = val?.constructor?.name;
  if (ctorName === 'NumericIncrementTransform' && typeof val.operand === 'number') {
    const base = Number(prevVal || 0);
    return (Number.isFinite(base) ? base : 0) + val.operand;
  }
  if (ctorName === 'DeleteTransform') {
    return undefined;
  }
  if (ctorName === 'ServerTimestampTransform') {
    return new Date().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeTransforms(item));
  }
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(val)) {
    if (v?.constructor?.name === 'DeleteTransform') continue;
    out[k] = sanitizeTransforms(v, prevVal?.[k]);
  }
  return out;
}

function setByPath(target: Record<string, any>, key: string, value: any) {
  const ctorName = value?.constructor?.name;
  if (ctorName === 'DeleteTransform') {
    if (key.includes('.')) {
      const parts = key.split('.');
      let cur = target;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur || typeof cur !== 'object') return;
        cur = cur[parts[i]];
      }
      if (cur && typeof cur === 'object') {
        delete cur[parts[parts.length - 1]];
      }
    } else {
      delete target[key];
    }
    return;
  }

  if (ctorName === 'NumericIncrementTransform' && typeof value.operand === 'number') {
    const existing = Number(getByPath(target, key) || 0);
    const nextVal = (Number.isFinite(existing) ? existing : 0) + value.operand;
    if (key.includes('.')) {
      const parts = key.split('.');
      let cur = target;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = nextVal;
    } else {
      target[key] = nextVal;
    }
    return;
  }

  if (key.includes('.')) {
    const parts = key.split('.');
    let cur = target;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = sanitizeTransforms(value, cur[parts[parts.length - 1]]);
  } else {
    target[key] = sanitizeTransforms(value, target[key]);
  }
}

function writeJsonAtomic() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${FALLBACK_JSON_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(jsonStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, FALLBACK_JSON_FILE);
  } catch (err) {
    console.warn('[ServerDb] Atomic JSON persistence warning:', err);
  }
}

function readDocRaw(collectionName: string, docId: string): Record<string, any> | undefined {
  ensureInitialized();
  if (sqliteDb && stmtGetDoc) {
    const row = stmtGetDoc.get(collectionName, docId);
    if (!row || typeof row.data !== 'string') return undefined;
    try {
      return JSON.parse(row.data);
    } catch {
      return undefined;
    }
  }
  const col = jsonStore[collectionName];
  return col?.[docId] ? JSON.parse(JSON.stringify(col[docId])) : undefined;
}

function writeDocRaw(collectionName: string, docId: string, docData: Record<string, any>, skipJsonFlush = false) {
  ensureInitialized();
  const nowIso = new Date().toISOString();
  const createdAt = typeof docData?.createdAt === 'string' ? docData.createdAt : nowIso;
  if (sqliteDb && stmtUpsertDoc) {
    stmtUpsertDoc.run(collectionName, docId, JSON.stringify(docData), createdAt, nowIso);
    return;
  }
  if (!jsonStore[collectionName]) jsonStore[collectionName] = {};
  jsonStore[collectionName][docId] = JSON.parse(JSON.stringify(docData));
  if (!skipJsonFlush) {
    writeJsonAtomic();
  }
}

function deleteDocRaw(collectionName: string, docId: string, skipJsonFlush = false) {
  ensureInitialized();
  if (sqliteDb && stmtDeleteDoc) {
    stmtDeleteDoc.run(collectionName, docId);
    return;
  }
  if (jsonStore[collectionName]) {
    delete jsonStore[collectionName][docId];
  }
  if (!skipJsonFlush) {
    writeJsonAtomic();
  }
}

function readCollectionEntries(collectionName: string): Array<{ id: string; data: Record<string, any> }> {
  ensureInitialized();
  if (sqliteDb && stmtGetCol) {
    const rows = stmtGetCol.all(collectionName);
    const out: Array<{ id: string; data: Record<string, any> }> = [];
    for (const row of rows) {
      try {
        out.push({ id: String(row.doc_id), data: JSON.parse(String(row.data)) });
      } catch {
        // skip corrupted row
      }
    }
    return out;
  }
  const col = jsonStore[collectionName] || {};
  return Object.entries(col).map(([id, data]) => ({
    id,
    data: JSON.parse(JSON.stringify(data)),
  }));
}

function buildSeededProduct(p: any, existing?: Record<string, any>): Record<string, any> {
  const id = String(p.id);
  const numPrice =
    Number(p.numericPrice) ||
    parseFloat(String(p.price).replace(/[^0-9.]/g, '')) ||
    0;
  const isAdminEdited = existing?.adminEdited === true;
  const existingImg = typeof existing?.image === 'string' ? existing.image.trim() : '';
  const isCustomUpload =
    isAdminEdited &&
    existingImg.length > 0 &&
    (existing?.imageEditedByAdmin === true ||
      existingImg.startsWith('/uploads/') ||
      existingImg.startsWith('uploads/') ||
      existingImg.startsWith('/api/uploads/') ||
      existingImg.startsWith('api/uploads/') ||
      existingImg.startsWith('data:image/') ||
      existingImg.includes('firebasestorage.googleapis.com') ||
      existingImg.includes('supabase.co/storage'));

  return {
    ...(existing || {}),
    ...p,
    id,
    name: isAdminEdited ? (existing?.name || p.name) : p.name,
    image: isCustomUpload ? existingImg : p.image,
    images:
      isCustomUpload && Array.isArray(existing?.images) && existing.images.length > 0
        ? existing.images
        : (p as any).images || [isCustomUpload ? existingImg : p.image].filter(Boolean),
    category: p.category || 'General',
    categoryId:
      (p as any).categoryId ||
      (p.category ? String(p.category).toLowerCase().replace(/\s+/g, '-') : 'general'),
    subcategoryId: isAdminEdited
      ? (existing?.subcategoryId ?? (p as any).subcategoryId ?? null)
      : ((p as any).subcategoryId || existing?.subcategoryId || null),
    subSubcategoryId: (p as any).subSubcategoryId || existing?.subSubcategoryId || null,
    unit: isAdminEdited
      ? (existing?.unit || (p as any).unit || '1 kg')
      : ((p as any).unit || existing?.unit || '1 kg'),
    price: isAdminEdited ? (existing?.price ?? p.price) : p.price,
    numericPrice: isAdminEdited ? (existing?.numericPrice ?? numPrice) : numPrice,
    mrp: isAdminEdited ? (existing?.mrp ?? (p as any).mrp) : (p as any).mrp,
    originalPrice: isAdminEdited ? (existing?.originalPrice ?? (p as any).originalPrice) : (p as any).originalPrice,
    discount: isAdminEdited ? (existing?.discount ?? (p as any).discount) : (p as any).discount,
    weights: isAdminEdited
      ? (Array.isArray(existing?.weights) ? existing.weights : (p as any).weights)
      : (p as any).weights,
    wholesalePrice: (p as any).wholesalePrice || existing?.wholesalePrice || numPrice,
    wholesaleEligible: (p as any).wholesaleEligible === true || existing?.wholesaleEligible === true,
    wholesaleUnit: (p as any).wholesaleUnit || existing?.wholesaleUnit || (p as any).unit || 'Wholesale Box',
    wholesaleMinQty: (p as any).wholesaleMinQty || existing?.wholesaleMinQty || 1,
    brand: (p as any).brand ?? existing?.brand ?? null,
    origin: isAdminEdited
      ? (existing?.origin ?? (p as any).origin ?? null)
      : ((p as any).origin ?? existing?.origin ?? null),
    count: (p as any).count ?? existing?.count ?? null,
    netWeight: (p as any).netWeight ?? existing?.netWeight ?? null,
    stock: typeof existing?.stock === 'number' ? existing.stock : 250,
    reservedStock: typeof existing?.reservedStock === 'number' ? existing.reservedStock : 0,
    stockStatus: existing?.stockStatus || 'in_stock',
    isDeleted: existing?.isDeleted === true ? true : false,
    adminEdited: isAdminEdited,
    imageEditedByAdmin: existing?.imageEditedByAdmin === true,
    updatedAt: existing?.updatedAt || new Date().toISOString(),
  };
}

const DEFAULT_GLOBAL_SETTINGS = {
  storeName: 'JIYOO Premium Products',
  contactEmail: 'shamsjiyoo@gmail.com',
  contactPhone: '+91 97393 91891',
  whatsappNumber: '919739391891',
  upiId: '9739391891@ybl',
  upiId2: '9739391891@paytm',
  deliveryFee: 40,
  freeDeliveryThreshold: 0,
  estimatedDeliveryTime: '30 - 60 mins',
  minOrderAmount: 0,
  aboutUs: {
    introText:
      'JIYOO (jiyooshams) is an emerging online service provider connecting businesses and consumers with the finest fresh fruits, vegetables, meat, seafood, and other premium produce, sourced through a strong network of farmers, importers, and distributors both locally and internationally.',
    objectiveText:
      'Our objective is to build an efficient and robust online & offline platform that showcases our strengths in quality, express service, and value for money. We specialize in exotic and imported fresh produce, while continuously expanding to offer a wider range of healthy food products.',
    visionText:
      'Our vision is to consistently deliver premium quality with a wide assortment of healthy foods while enhancing customer experience through customized solutions and a pay-per-demand model.',
    standardsText:
      'With an experienced team serving hotels, retail stores, restaurants, general trade, and end-users, we are committed to maintaining the highest standards of hygiene, safety, and customer satisfaction in everything we do.',
    founderName: 'Syed Shams',
    founderRole: 'Founder & CEO',
    mdName: 'Dr. Mehraj Sultana',
    mdRole: 'Managing Director (MD)',
    marketedBy: 'Shams',
    contactPhone: '+91 97393 91891',
  },
};

const DEFAULT_WELCOME_COUPON = {
  id: 'WELCOME10',
  code: 'WELCOME10',
  discountType: 'percentage',
  discountValue: 10,
  description: '10% off your fresh produce order',
  minOrderValue: 299,
  isActive: true,
  usedCount: 0,
};

function initSqliteDatabase(): boolean {
  const sqliteMod = loadNodeSqliteModule();
  if (!sqliteMod) return false;

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new sqliteMod.DatabaseSync(SQLITE_DB_FILE);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA temp_store = MEMORY;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        doc_id TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (collection, doc_id)
      );

      CREATE INDEX IF NOT EXISTS idx_documents_collection_updated
        ON documents (collection, updated_at DESC);

      CREATE INDEX IF NOT EXISTS idx_users_email
        ON documents (json_extract(data, '$.email'))
        WHERE collection = 'users';

      CREATE INDEX IF NOT EXISTS idx_orders_user_id
        ON documents (json_extract(data, '$.userId'))
        WHERE collection = 'orders';

      CREATE INDEX IF NOT EXISTS idx_orders_razorpay_id
        ON documents (json_extract(data, '$.razorpay_order_id'))
        WHERE collection = 'orders';

      CREATE INDEX IF NOT EXISTS idx_orders_status
        ON documents (json_extract(data, '$.orderStatus'))
        WHERE collection = 'orders';

      CREATE INDEX IF NOT EXISTS idx_orders_created_at
        ON documents (json_extract(data, '$.createdAt'))
        WHERE collection = 'orders';

      CREATE INDEX IF NOT EXISTS idx_audit_created_at
        ON documents (json_extract(data, '$.createdAt'))
        WHERE collection = 'audit_logs';
    `);

    sqliteDb = db;
    stmtGetDoc = db.prepare('SELECT data FROM documents WHERE collection = ? AND doc_id = ?');
    stmtGetCol = db.prepare('SELECT doc_id, data FROM documents WHERE collection = ?');
    stmtUpsertDoc = db.prepare(`
      INSERT INTO documents (collection, doc_id, data, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(collection, doc_id) DO UPDATE SET
        data = excluded.data,
        updated_at = excluded.updated_at
    `);
    stmtDeleteDoc = db.prepare('DELETE FROM documents WHERE collection = ? AND doc_id = ?');
    stmtCountAll = db.prepare('SELECT COUNT(*) AS cnt FROM documents');
    stmtListCollections = db.prepare('SELECT collection, COUNT(*) AS cnt FROM documents GROUP BY collection');
    stmtSelectAll = db.prepare('SELECT collection, doc_id, data FROM documents');
    activeEngine = 'sqlite-wal';

    // Graceful WAL flush on process shutdown
    const checkpointAndClose = () => {
      try {
        sqliteDb?.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // ignore shutdown checkpoint errors
      }
    };
    process.once('beforeExit', checkpointAndClose);

    return true;
  } catch (err) {
    console.warn('[ServerDb] SQLite initialization failed, falling back to atomic JSON:', err);
    sqliteDb = null;
    activeEngine = 'json-atomic';
    return false;
  }
}

function seedCoreCatalogAndDefaults() {
  const nowIso = new Date().toISOString();

  if (sqliteDb && stmtGetDoc && stmtUpsertDoc && stmtCountAll) {
    // One-time automatic migration from legacy store-db.json into SQLite
    const countRow = stmtCountAll.get();
    const existingCount = Number(countRow?.cnt || 0);
    if (existingCount === 0) {
      const legacyFile = fs.existsSync(FALLBACK_JSON_FILE)
        ? FALLBACK_JSON_FILE
        : fs.existsSync(BUNDLED_JSON_FILE)
        ? BUNDLED_JSON_FILE
        : null;
      if (legacyFile) {
        try {
          const parsed = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
          if (parsed && typeof parsed === 'object') {
            sqliteDb.exec('BEGIN IMMEDIATE;');
            try {
              for (const [colName, colDocs] of Object.entries(parsed)) {
                if (!colDocs || typeof colDocs !== 'object') continue;
                for (const [docId, docVal] of Object.entries(colDocs as Record<string, any>)) {
                  if (!docVal || typeof docVal !== 'object') continue;
                  const createdAt = typeof docVal.createdAt === 'string' ? docVal.createdAt : nowIso;
                  stmtUpsertDoc.run(colName, String(docId), JSON.stringify(docVal), createdAt, nowIso);
                }
              }
              sqliteDb.exec('COMMIT;');
            } catch (migErr) {
              sqliteDb.exec('ROLLBACK;');
              console.warn('[ServerDb] Legacy JSON migration rolled back:', migErr);
            }
          }
        } catch (err) {
          console.warn('[ServerDb] Could not parse legacy store-db.json during migration:', err);
        }
      }
    }

    // Ensure all 181 bundled products, delivery pincodes, wholesale zone, default settings, and coupon exist atomically
    sqliteDb.exec('BEGIN IMMEDIATE;');
    try {
      for (const p of BUNDLED_PRODUCTS) {
        const id = String(p.id);
        const row = stmtGetDoc.get('products', id);
        const existing = row?.data ? JSON.parse(row.data) : undefined;
        const merged = buildSeededProduct(p, existing);
        stmtUpsertDoc.run('products', id, JSON.stringify(merged), existing?.createdAt || nowIso, merged.updatedAt || nowIso);
      }

      for (const [pin, pinRow] of Object.entries(DEFAULT_RETAIL_PINCODES)) {
        if (!stmtGetDoc.get('deliveryPincodes', pin)) {
          stmtUpsertDoc.run('deliveryPincodes', pin, JSON.stringify({ ...pinRow }), nowIso, nowIso);
        }
      }

      const existingZones = stmtGetCol!.all('wholesaleZones');
      if (existingZones.length === 0) {
        stmtUpsertDoc.run(
          'wholesaleZones',
          DEFAULT_PAN_INDIA_WHOLESALE_ZONE.id,
          JSON.stringify({ ...DEFAULT_PAN_INDIA_WHOLESALE_ZONE }),
          nowIso,
          nowIso
        );
      }

      if (!stmtGetDoc.get('settings', 'global')) {
        stmtUpsertDoc.run('settings', 'global', JSON.stringify(DEFAULT_GLOBAL_SETTINGS), nowIso, nowIso);
      }

      if (!stmtGetDoc.get('coupons', 'WELCOME10')) {
        stmtUpsertDoc.run('coupons', 'WELCOME10', JSON.stringify(DEFAULT_WELCOME_COUPON), nowIso, nowIso);
      }

      sqliteDb.exec('COMMIT;');
    } catch (seedErr) {
      sqliteDb.exec('ROLLBACK;');
      console.error('[ServerDb] Startup seed transaction failed:', seedErr);
    }
    return;
  }

  // Fallback atomic JSON initialization
  try {
    const sourceFile = fs.existsSync(FALLBACK_JSON_FILE)
      ? FALLBACK_JSON_FILE
      : fs.existsSync(BUNDLED_JSON_FILE)
      ? BUNDLED_JSON_FILE
      : null;
    if (sourceFile) {
      const parsed = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        jsonStore = parsed;
      }
    }
  } catch {
    jsonStore = {};
  }

  if (!jsonStore.products) jsonStore.products = {};
  for (const p of BUNDLED_PRODUCTS) {
    const id = String(p.id);
    jsonStore.products[id] = buildSeededProduct(p, jsonStore.products[id]);
  }
  if (!jsonStore.deliveryPincodes) jsonStore.deliveryPincodes = {};
  for (const [pin, row] of Object.entries(DEFAULT_RETAIL_PINCODES)) {
    if (!jsonStore.deliveryPincodes[pin]) jsonStore.deliveryPincodes[pin] = { ...row };
  }
  if (!jsonStore.wholesaleZones) jsonStore.wholesaleZones = {};
  if (Object.keys(jsonStore.wholesaleZones).length === 0) {
    jsonStore.wholesaleZones[DEFAULT_PAN_INDIA_WHOLESALE_ZONE.id] = { ...DEFAULT_PAN_INDIA_WHOLESALE_ZONE };
  }
  if (!jsonStore.settings) jsonStore.settings = {};
  if (!jsonStore.settings.global) jsonStore.settings.global = { ...DEFAULT_GLOBAL_SETTINGS };
  if (!jsonStore.coupons) jsonStore.coupons = {};
  if (!jsonStore.coupons.WELCOME10) jsonStore.coupons.WELCOME10 = { ...DEFAULT_WELCOME_COUPON };
  if (!jsonStore.orders) jsonStore.orders = {};
  if (!jsonStore.users) jsonStore.users = {};
  if (!jsonStore.audit_logs) jsonStore.audit_logs = {};
  writeJsonAtomic();
}

function ensureInitialized() {
  if (initialized) return;
  initialized = true;

  initSqliteDatabase();
  seedCoreCatalogAndDefaults();

  if (getSupabaseConfig().enabled) {
    void fetchAllDocumentsFromSupabase()
      .then((remoteStore) => {
        if (!remoteStore) return;
        for (const [colName, docs] of Object.entries(remoteStore)) {
          for (const [docId, docData] of Object.entries(docs)) {
            if (!docData || typeof docData !== 'object') continue;
            if (colName === 'products') {
              const existing = readDocRaw('products', docId);
              writeDocRaw('products', docId, { ...(existing || {}), ...docData, id: docId });
            } else {
              writeDocRaw(colName, docId, docData);
            }
          }
        }
      })
      .catch((err) => {
        console.warn('[ServerDb] Background Supabase hydration skipped:', err);
      });
  }
}

export function getFallbackStoreSnapshot(): Record<string, CollectionStore> {
  ensureInitialized();
  if (sqliteDb && stmtSelectAll) {
    const out: Record<string, CollectionStore> = {};
    const rows = stmtSelectAll.all();
    for (const row of rows) {
      const col = String(row.collection);
      const id = String(row.doc_id);
      if (!out[col]) out[col] = {};
      try {
        out[col][id] = JSON.parse(String(row.data));
      } catch {
        // skip invalid JSON
      }
    }
    return out;
  }
  return JSON.parse(JSON.stringify(jsonStore));
}

export function getDatabaseDiagnostics(): {
  engine: 'sqlite-wal' | 'json-atomic';
  healthy: boolean;
  journalMode: string;
  totalDocuments: number;
  collections: Record<string, number>;
} {
  ensureInitialized();
  if (sqliteDb && stmtListCollections) {
    try {
      const modeRow = sqliteDb.prepare('PRAGMA journal_mode;').get();
      const quickCheck = sqliteDb.prepare('PRAGMA quick_check(1);').get();
      const colRows = stmtListCollections.all();
      const collections: Record<string, number> = {};
      let totalDocuments = 0;
      for (const r of colRows) {
        const cnt = Number(r.cnt || 0);
        collections[String(r.collection)] = cnt;
        totalDocuments += cnt;
      }
      const checkVal = String(Object.values(quickCheck || {})[0] || '').toLowerCase();
      return {
        engine: 'sqlite-wal',
        healthy: checkVal === 'ok',
        journalMode: String(Object.values(modeRow || {})[0] || 'wal').toLowerCase(),
        totalDocuments,
        collections,
      };
    } catch {
      return {
        engine: 'sqlite-wal',
        healthy: false,
        journalMode: 'unknown',
        totalDocuments: 0,
        collections: {},
      };
    }
  }
  const collections: Record<string, number> = {};
  let totalDocuments = 0;
  for (const [k, v] of Object.entries(jsonStore)) {
    const cnt = Object.keys(v || {}).length;
    collections[k] = cnt;
    totalDocuments += cnt;
  }
  return {
    engine: activeEngine,
    healthy: true,
    journalMode: 'atomic-json',
    totalDocuments,
    collections,
  };
}

class FallbackDocumentSnapshot {
  readonly id: string;
  readonly ref: FallbackDocumentReference;
  private readonly _data: Record<string, any> | undefined;

  constructor(ref: FallbackDocumentReference, data: Record<string, any> | undefined) {
    this.id = ref.id;
    this.ref = ref;
    this._data = data ? JSON.parse(JSON.stringify(data)) : undefined;
  }

  get exists(): boolean {
    return this._data !== undefined;
  }

  data(): any {
    return this._data ? JSON.parse(JSON.stringify(this._data)) : undefined;
  }
}

class FallbackDocumentReference {
  readonly id: string;
  readonly collectionName: string;
  readonly path: string;

  constructor(collectionName: string, id: string) {
    this.collectionName = collectionName;
    this.id = String(id);
    this.path = `${collectionName}/${this.id}`;
  }

  collection(subCollectionName: string): FallbackCollectionReference {
    return new FallbackCollectionReference(`${this.path}/${subCollectionName}`);
  }

  async get(): Promise<FallbackDocumentSnapshot> {
    const data = readDocRaw(this.collectionName, this.id);
    return new FallbackDocumentSnapshot(this, data);
  }

  applySetSync(data: Record<string, any>, options?: { merge?: boolean }, skipJsonFlush = false): Record<string, any> {
    const existing = options?.merge ? readDocRaw(this.collectionName, this.id) : undefined;
    const current: Record<string, any> = existing ? { ...existing } : {};
    for (const [k, v] of Object.entries(data || {})) {
      setByPath(current, k, v);
    }
    if (this.collectionName === 'products') {
      current.adminEdited = true;
    }
    writeDocRaw(this.collectionName, this.id, current, skipJsonFlush);
    return current;
  }

  applyUpdateSync(data: Record<string, any>, skipJsonFlush = false): Record<string, any> {
    const existing = readDocRaw(this.collectionName, this.id);
    const current: Record<string, any> = existing ? { ...existing } : {};
    for (const [k, v] of Object.entries(data || {})) {
      setByPath(current, k, v);
    }
    if (this.collectionName === 'products') {
      current.adminEdited = true;
    }
    writeDocRaw(this.collectionName, this.id, current, skipJsonFlush);
    return current;
  }

  applyDeleteSync(skipJsonFlush = false): void {
    deleteDocRaw(this.collectionName, this.id, skipJsonFlush);
  }

  async set(data: Record<string, any>, options?: { merge?: boolean }): Promise<void> {
    const saved = this.applySetSync(data, options);
    void syncDocumentToSupabase(this.collectionName, this.id, saved);
  }

  async update(data: Record<string, any>): Promise<void> {
    const saved = this.applyUpdateSync(data);
    void syncDocumentToSupabase(this.collectionName, this.id, saved);
  }

  async delete(): Promise<void> {
    this.applyDeleteSync();
    void deleteDocumentFromSupabase(this.collectionName, this.id);
  }
}

interface FilterSpec {
  field: string;
  op: string;
  value: any;
}

interface OrderSpec {
  field: string;
  dir: 'asc' | 'desc';
}

class FallbackQuery {
  protected readonly collectionName: string;
  protected readonly filters: FilterSpec[];
  protected readonly orders: OrderSpec[];
  protected readonly startAfterValues: any[] | null;
  protected readonly limitCount: number | null;

  constructor(
    collectionName: string,
    filters: FilterSpec[] = [],
    orders: OrderSpec[] = [],
    startAfterValues: any[] | null = null,
    limitCount: number | null = null
  ) {
    this.collectionName = collectionName;
    this.filters = filters;
    this.orders = orders;
    this.startAfterValues = startAfterValues;
    this.limitCount = limitCount;
  }

  where(field: string, op: string, value: any): FallbackQuery {
    return new FallbackQuery(
      this.collectionName,
      [...this.filters, { field, op, value }],
      this.orders,
      this.startAfterValues,
      this.limitCount
    );
  }

  orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): FallbackQuery {
    return new FallbackQuery(
      this.collectionName,
      this.filters,
      [...this.orders, { field, dir }],
      this.startAfterValues,
      this.limitCount
    );
  }

  startAfter(...values: any[]): FallbackQuery {
    return new FallbackQuery(
      this.collectionName,
      this.filters,
      this.orders,
      values,
      this.limitCount
    );
  }

  limit(n: number): FallbackQuery {
    return new FallbackQuery(
      this.collectionName,
      this.filters,
      this.orders,
      this.startAfterValues,
      n
    );
  }

  async get(): Promise<{
    empty: boolean;
    size: number;
    docs: FallbackDocumentSnapshot[];
    forEach: (cb: (d: FallbackDocumentSnapshot) => void) => void;
  }> {
    let entries = readCollectionEntries(this.collectionName).map(({ id, data }) => ({
      id,
      data,
      ref: new FallbackDocumentReference(this.collectionName, id),
    }));

    for (const f of this.filters) {
      entries = entries.filter((entry) => {
        const actual = getByPath(entry.data, f.field, entry.id);
        switch (f.op) {
          case '==':
            return actual === f.value;
          case '!=':
            return actual !== f.value;
          case 'in':
            return Array.isArray(f.value) && f.value.includes(actual);
          case 'array-contains':
            return Array.isArray(actual) && actual.includes(f.value);
          case '<':
            return actual < f.value;
          case '<=':
            return actual <= f.value;
          case '>':
            return actual > f.value;
          case '>=':
            return actual >= f.value;
          default:
            return true;
        }
      });
    }

    if (this.orders.length > 0) {
      entries.sort((a, b) => {
        for (const o of this.orders) {
          const av = getByPath(a.data, o.field, a.id) ?? '';
          const bv = getByPath(b.data, o.field, b.id) ?? '';
          if (av < bv) return o.dir === 'asc' ? -1 : 1;
          if (av > bv) return o.dir === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }

    if (this.startAfterValues && this.startAfterValues.length > 0 && this.orders.length > 0) {
      const firstVal = this.startAfterValues[0];
      if (firstVal && typeof firstVal === 'object' && 'id' in firstVal && typeof firstVal.data === 'function') {
        const snapId = firstVal.id;
        const idx = entries.findIndex((e) => e.id === snapId);
        entries = idx >= 0 ? entries.slice(idx + 1) : [];
      } else {
        const startIndex = entries.findIndex((entry) => {
          for (let i = 0; i < this.startAfterValues!.length; i++) {
            const o = this.orders[i];
            if (!o) break;
            const actual = getByPath(entry.data, o.field, entry.id);
            const cursorVal = this.startAfterValues![i];
            if (actual === cursorVal) continue;
            return o.dir === 'asc' ? actual > cursorVal : actual < cursorVal;
          }
          return false;
        });
        entries = startIndex >= 0 ? entries.slice(startIndex) : [];
      }
    }

    if (typeof this.limitCount === 'number' && this.limitCount >= 0) {
      entries = entries.slice(0, this.limitCount);
    }

    const docs = entries.map((e) => new FallbackDocumentSnapshot(e.ref, e.data));
    return {
      empty: docs.length === 0,
      size: docs.length,
      docs,
      forEach: (cb) => docs.forEach(cb),
    };
  }
}

class FallbackCollectionReference extends FallbackQuery {
  constructor(collectionName: string) {
    super(collectionName);
  }

  doc(id?: string): FallbackDocumentReference {
    const resolvedId = id || `doc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    return new FallbackDocumentReference(this.collectionName, resolvedId);
  }

  async add(data: Record<string, any>): Promise<FallbackDocumentReference> {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
}

type PendingOp =
  | { kind: 'set'; ref: FallbackDocumentReference; data: Record<string, any>; options?: { merge?: boolean } }
  | { kind: 'create'; ref: FallbackDocumentReference; data: Record<string, any> }
  | { kind: 'update'; ref: FallbackDocumentReference; data: Record<string, any> }
  | { kind: 'delete'; ref: FallbackDocumentReference };

function executePendingOpsAtomically(ops: PendingOp[]) {
  ensureInitialized();
  const postSync: Array<() => void> = [];

  if (sqliteDb) {
    sqliteDb.exec('BEGIN IMMEDIATE;');
    try {
      for (const op of ops) {
        if (op.kind === 'create') {
          const exists = readDocRaw(op.ref.collectionName, op.ref.id);
          if (exists !== undefined) {
            const err: any = new Error(`Document already exists: ${op.ref.path}`);
            err.code = 6; // ALREADY_EXISTS (matches Firestore Admin SDK)
            throw err;
          }
          const saved = op.ref.applySetSync(op.data);
          postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
        } else if (op.kind === 'set') {
          const saved = op.ref.applySetSync(op.data, op.options);
          postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
        } else if (op.kind === 'update') {
          const saved = op.ref.applyUpdateSync(op.data);
          postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
        } else if (op.kind === 'delete') {
          op.ref.applyDeleteSync();
          postSync.push(() => void deleteDocumentFromSupabase(op.ref.collectionName, op.ref.id));
        }
      }
      sqliteDb.exec('COMMIT;');
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
    postSync.forEach((fn) => fn());
    return;
  }

  // Atomic rollback for JSON fallback
  const snapshotBefore = JSON.parse(JSON.stringify(jsonStore));
  try {
    for (const op of ops) {
      if (op.kind === 'create') {
        const exists = readDocRaw(op.ref.collectionName, op.ref.id);
        if (exists !== undefined) {
          const err: any = new Error(`Document already exists: ${op.ref.path}`);
          err.code = 6;
          throw err;
        }
        const saved = op.ref.applySetSync(op.data, undefined, true);
        postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
      } else if (op.kind === 'set') {
        const saved = op.ref.applySetSync(op.data, op.options, true);
        postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
      } else if (op.kind === 'update') {
        const saved = op.ref.applyUpdateSync(op.data, true);
        postSync.push(() => void syncDocumentToSupabase(op.ref.collectionName, op.ref.id, saved));
      } else if (op.kind === 'delete') {
        op.ref.applyDeleteSync(true);
        postSync.push(() => void deleteDocumentFromSupabase(op.ref.collectionName, op.ref.id));
      }
    }
    writeJsonAtomic();
  } catch (err) {
    jsonStore = snapshotBefore;
    throw err;
  }
  postSync.forEach((fn) => fn());
}

class FallbackWriteBatch {
  private ops: PendingOp[] = [];
  private readonly runSerialized: <T>(fn: () => Promise<T>) => Promise<T>;

  constructor(runSerialized: <T>(fn: () => Promise<T>) => Promise<T>) {
    this.runSerialized = runSerialized;
  }

  set(ref: FallbackDocumentReference, data: Record<string, any>, options?: { merge?: boolean }) {
    this.ops.push({ kind: 'set', ref, data, options });
    return this;
  }

  create(ref: FallbackDocumentReference, data: Record<string, any>) {
    this.ops.push({ kind: 'create', ref, data });
    return this;
  }

  update(ref: FallbackDocumentReference, data: Record<string, any>) {
    this.ops.push({ kind: 'update', ref, data });
    return this;
  }

  delete(ref: FallbackDocumentReference) {
    this.ops.push({ kind: 'delete', ref });
    return this;
  }

  async commit(): Promise<void> {
    const opsToRun = this.ops;
    this.ops = [];
    if (opsToRun.length === 0) return;
    await this.runSerialized(async () => {
      executePendingOpsAtomically(opsToRun);
    });
  }
}

class FallbackTransaction {
  private pendingOps: PendingOp[] = [];

  async get(target: FallbackDocumentReference | FallbackQuery): Promise<any> {
    return target.get();
  }

  set(ref: FallbackDocumentReference, data: Record<string, any>, options?: { merge?: boolean }) {
    this.pendingOps.push({ kind: 'set', ref, data, options });
    return this;
  }

  create(ref: FallbackDocumentReference, data: Record<string, any>) {
    this.pendingOps.push({ kind: 'create', ref, data });
    return this;
  }

  update(ref: FallbackDocumentReference, data: Record<string, any>) {
    this.pendingOps.push({ kind: 'update', ref, data });
    return this;
  }

  delete(ref: FallbackDocumentReference) {
    this.pendingOps.push({ kind: 'delete', ref });
    return this;
  }

  commitPending(): void {
    const opsToRun = this.pendingOps;
    this.pendingOps = [];
    if (opsToRun.length === 0) return;
    executePendingOpsAtomically(opsToRun);
  }
}

export class ServerFallbackFirestore {
  private txMutex: Promise<void> = Promise.resolve();

  private async runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    let releaseMutex!: () => void;
    const prevMutex = this.txMutex;
    this.txMutex = new Promise<void>((resolve) => {
      releaseMutex = resolve;
    });
    await prevMutex;
    try {
      return await fn();
    } finally {
      releaseMutex();
    }
  }

  collection(name: string): FallbackCollectionReference {
    return new FallbackCollectionReference(name);
  }

  async getAll(...refs: FallbackDocumentReference[]): Promise<FallbackDocumentSnapshot[]> {
    return Promise.all(refs.map((r) => r.get()));
  }

  batch(): FallbackWriteBatch {
    return new FallbackWriteBatch((fn) => this.runSerialized(fn));
  }

  async runTransaction<T>(updateFunction: (tx: FallbackTransaction) => Promise<T>): Promise<T> {
    return this.runSerialized(async () => {
      const tx = new FallbackTransaction();
      const result = await updateFunction(tx);
      tx.commitPending();
      return result;
    });
  }
}

export const serverFallbackDb = new ServerFallbackFirestore();
