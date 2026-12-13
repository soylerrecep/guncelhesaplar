import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  CompanyAccount,
  Invoice,
  Payment,
  AppSettings,
  PaymentMethod
} from '../types';
import { OperationType, handleFirestoreError } from './firestoreError';
import { defaultSettings } from '../data/initialData';

const VALID_PAYMENT_METHODS: PaymentMethod[] = [
  'Banka Havalesi/EFT',
  'Nakit',
  'Çek',
  'Senet',
  'Kredi Kartı',
  'Diğer'
];

export function sanitizeFirestoreId(raw: string, prefix = 'id'): string {
  const cleaned = (raw || '')
    .toString()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${prefix}-${Date.now()}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as any).toDate === 'function') {
    return (val as any).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function cleanMap(obj?: Record<string, any>): Record<string, any> | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const cleaned: Record<string, any> = {};
  const keys = Object.keys(obj).slice(0, 30);
  for (const key of keys) {
    const val = obj[key];
    if (val !== undefined && val !== null && val !== '') {
      cleaned[key] = val;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function cleanCustomColumns(cols?: any[]): any[] {
  if (!Array.isArray(cols)) return [];
  return cols.slice(0, 30).map((col) => {
    const out: Record<string, any> = {
      id: sanitizeFirestoreId(col.id || `col_${Date.now()}`, 'col'),
      name: String(col.name || 'Sütun').slice(0, 100),
      type: col.type === 'number' || col.type === 'date' ? col.type : 'text',
      target: col.target === 'payment' ? 'payment' : 'invoice'
    };
    if (col.placeholder) {
      out.placeholder = String(col.placeholder).slice(0, 100);
    }
    return out;
  });
}

function normalizePaymentMethod(method: string): PaymentMethod {
  if (VALID_PAYMENT_METHODS.includes(method as PaymentMethod)) {
    return method as PaymentMethod;
  }
  return 'Diğer';
}

function buildCompanyCreatePayload(uid: string, comp: CompanyAccount) {
  const safeId = sanitizeFirestoreId(comp.id, 'comp');
  const payload: Record<string, any> = {
    id: safeId,
    ownerId: uid,
    name: (comp.name || 'İsimsiz Şirket').trim().slice(0, 200),
    gridRow: Math.min(5000, Math.max(1, Math.trunc(Number(comp.gridRow) || 1))),
    gridCol: Math.min(11, Math.max(1, Math.trunc(Number(comp.gridCol) || 1))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (comp.phone !== undefined && comp.phone !== null) {
    payload.phone = String(comp.phone).slice(0, 50);
  }
  if (comp.taxNumber !== undefined && comp.taxNumber !== null) {
    payload.taxNumber = String(comp.taxNumber).slice(0, 50);
  }
  if (comp.taxOffice !== undefined && comp.taxOffice !== null) {
    payload.taxOffice = String(comp.taxOffice).slice(0, 100);
  }
  if (comp.address !== undefined && comp.address !== null) {
    payload.address = String(comp.address).slice(0, 500);
  }
  if (comp.notes !== undefined && comp.notes !== null) {
    payload.notes = String(comp.notes).slice(0, 2000);
  }
  if (Array.isArray(comp.customColumns)) {
    payload.customColumns = cleanCustomColumns(comp.customColumns);
  }
  if (Array.isArray(comp.invoiceColumnOrder)) {
    payload.invoiceColumnOrder = comp.invoiceColumnOrder.slice(0, 40).map((s) => String(s).slice(0, 128));
  }
  if (Array.isArray(comp.paymentColumnOrder)) {
    payload.paymentColumnOrder = comp.paymentColumnOrder.slice(0, 40).map((s) => String(s).slice(0, 128));
  }

  return payload;
}

function buildInvoiceCreatePayload(uid: string, inv: Invoice, companyIdOverride?: string) {
  const safeId = sanitizeFirestoreId(inv.id, 'inv');
  const safeCompanyId = sanitizeFirestoreId(companyIdOverride || inv.companyId, 'comp');
  const safeAmount = Number.isFinite(Number(inv.amount)) ? Number(inv.amount) : 0;

  const payload: Record<string, any> = {
    id: safeId,
    ownerId: uid,
    companyId: safeCompanyId,
    date: (inv.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
    invoiceNo: (inv.invoiceNo || 'FATURA').trim().slice(0, 100) || 'FATURA',
    amount: safeAmount,
    description: String(inv.description || '').slice(0, 1000),
    isReconciled: Boolean(inv.isReconciled),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const cleanedFields = cleanMap(inv.customFields);
  if (cleanedFields) {
    payload.customFields = cleanedFields;
  }

  return payload;
}

function buildPaymentCreatePayload(uid: string, pay: Payment, companyIdOverride?: string) {
  const safeId = sanitizeFirestoreId(pay.id, 'pay');
  const safeCompanyId = sanitizeFirestoreId(companyIdOverride || pay.companyId, 'comp');
  const safeAmount = Number.isFinite(Number(pay.amount)) ? Number(pay.amount) : 0;

  const payload: Record<string, any> = {
    id: safeId,
    ownerId: uid,
    companyId: safeCompanyId,
    date: (pay.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
    amount: safeAmount,
    description: String(pay.description || '').slice(0, 1000),
    paymentMethod: normalizePaymentMethod(pay.paymentMethod),
    isReconciled: Boolean(pay.isReconciled),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const cleanedFields = cleanMap(pay.customFields);
  if (cleanedFields) {
    payload.customFields = cleanedFields;
  }

  return payload;
}

// =========================================================================
// WORKSPACE & SETTINGS
// =========================================================================
export async function ensureCloudWorkspace(uid: string, fallbackSettings: AppSettings): Promise<boolean> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        mainCompanyName: (fallbackSettings.mainCompanyName || defaultSettings.mainCompanyName).slice(0, 200),
        mainCompanyTaxNo: (fallbackSettings.mainCompanyTaxNo || '').slice(0, 50),
        fiscalYear: Number.isInteger(fallbackSettings.fiscalYear) ? fallbackSettings.fiscalYear : defaultSettings.fiscalYear,
        currency: (fallbackSettings.currency || defaultSettings.currency).slice(0, 10),
        companyDetailTheme: fallbackSettings.companyDetailTheme === 'fresh' ? 'fresh' : 'dark',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudSettings(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const fields = {
      mainCompanyName: (settings.mainCompanyName || defaultSettings.mainCompanyName).slice(0, 200),
      mainCompanyTaxNo: (settings.mainCompanyTaxNo || '').slice(0, 50),
      fiscalYear: Number.isInteger(settings.fiscalYear) ? Math.min(2100, Math.max(0, settings.fiscalYear)) : 2026,
      currency: (settings.currency || '₺').slice(0, 10),
      companyDetailTheme: settings.companyDetailTheme === 'fresh' ? 'fresh' : 'dark',
      updatedAt: serverTimestamp()
    };

    if (snap.exists()) {
      await updateDoc(userRef, fields);
    } else {
      await setDoc(userRef, {
        uid,
        ...fields,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =========================================================================
// CHECK CLOUD WORKSPACE STATUS (FOR MIGRATION / SECOND DEVICE SYNC)
// =========================================================================
export async function checkCloudHasData(uid: string): Promise<boolean> {
  const path = `users/${uid}/companies`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(1)
    );
    const snap = await getDocs(q);
    return !snap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getCloudWorkspaceCounts(uid: string): Promise<{
  companies: number;
  invoices: number;
  payments: number;
}> {
  const basePath = `users/${uid}`;
  try {
    const [companiesSnap, invoicesSnap, paymentsSnap] = await Promise.all([
      getDocs(query(collection(db, `${basePath}/companies`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `${basePath}/invoices`), where('ownerId', '==', uid), limit(3000))),
      getDocs(query(collection(db, `${basePath}/payments`), where('ownerId', '==', uid), limit(3000)))
    ]);
    return {
      companies: companiesSnap.size,
      invoices: invoicesSnap.size,
      payments: paymentsSnap.size
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

// =========================================================================
// REAL-TIME SUBSCRIPTIONS (PC <-> PHONE LIVE SYNC)
// =========================================================================
export interface CloudWorkspaceCallbacks {
  onSettings: (settings: AppSettings) => void;
  onCompanies: (companies: CompanyAccount[]) => void;
  onInvoices: (invoices: Invoice[]) => void;
  onPayments: (payments: Payment[]) => void;
  onError?: (err: Error) => void;
}

export function subscribeCloudWorkspace(
  uid: string,
  callbacks: CloudWorkspaceCallbacks
): Unsubscribe {
  const userPath = `users/${uid}`;
  const companiesPath = `users/${uid}/companies`;
  const invoicesPath = `users/${uid}/invoices`;
  const paymentsPath = `users/${uid}/payments`;

  const unsubUser = onSnapshot(
    doc(db, userPath),
    (snapshot) => {
      if (snapshot.exists()) {
        const d = snapshot.data({ serverTimestamps: 'estimate' });
        callbacks.onSettings({
          mainCompanyName: d.mainCompanyName || defaultSettings.mainCompanyName,
          mainCompanyTaxNo: d.mainCompanyTaxNo || '',
          fiscalYear: typeof d.fiscalYear === 'number' ? d.fiscalYear : defaultSettings.fiscalYear,
          currency: d.currency || '₺',
          companyDetailTheme: d.companyDetailTheme === 'fresh' ? 'fresh' : 'dark'
        });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userPath);
      } catch (e) {
        callbacks.onError?.(e as Error);
      }
    }
  );

  const companiesQuery = query(
    collection(db, companiesPath),
    where('ownerId', '==', uid),
    limit(500)
  );
  const unsubCompanies = onSnapshot(
    companiesQuery,
    (snapshot) => {
      const list: CompanyAccount[] = snapshot.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: data.id || d.id,
          name: data.name || '',
          gridRow: typeof data.gridRow === 'number' ? data.gridRow : 1,
          gridCol: typeof data.gridCol === 'number' ? data.gridCol : 1,
          phone: data.phone || undefined,
          taxNumber: data.taxNumber || undefined,
          taxOffice: data.taxOffice || undefined,
          address: data.address || undefined,
          notes: data.notes || undefined,
          customColumns: Array.isArray(data.customColumns) ? data.customColumns : undefined,
          invoiceColumnOrder: Array.isArray(data.invoiceColumnOrder) ? data.invoiceColumnOrder : undefined,
          paymentColumnOrder: Array.isArray(data.paymentColumnOrder) ? data.paymentColumnOrder : undefined,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt)
        };
      });
      callbacks.onCompanies(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, companiesPath);
      } catch (e) {
        callbacks.onError?.(e as Error);
      }
    }
  );

  const invoicesQuery = query(
    collection(db, invoicesPath),
    where('ownerId', '==', uid),
    limit(3000)
  );
  const unsubInvoices = onSnapshot(
    invoicesQuery,
    (snapshot) => {
      const list: Invoice[] = snapshot.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: data.id || d.id,
          companyId: data.companyId,
          date: data.date || '',
          invoiceNo: data.invoiceNo || '',
          amount: typeof data.amount === 'number' ? data.amount : 0,
          description: data.description || '',
          customFields: data.customFields || undefined,
          isReconciled: Boolean(data.isReconciled),
          createdAt: toIsoString(data.createdAt)
        };
      });
      callbacks.onInvoices(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, invoicesPath);
      } catch (e) {
        callbacks.onError?.(e as Error);
      }
    }
  );

  const paymentsQuery = query(
    collection(db, paymentsPath),
    where('ownerId', '==', uid),
    limit(3000)
  );
  const unsubPayments = onSnapshot(
    paymentsQuery,
    (snapshot) => {
      const list: Payment[] = snapshot.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: data.id || d.id,
          companyId: data.companyId,
          date: data.date || '',
          amount: typeof data.amount === 'number' ? data.amount : 0,
          description: data.description || '',
          paymentMethod: normalizePaymentMethod(data.paymentMethod),
          customFields: data.customFields || undefined,
          isReconciled: Boolean(data.isReconciled),
          createdAt: toIsoString(data.createdAt)
        };
      });
      callbacks.onPayments(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, paymentsPath);
      } catch (e) {
        callbacks.onError?.(e as Error);
      }
    }
  );

  return () => {
    unsubUser();
    unsubCompanies();
    unsubInvoices();
    unsubPayments();
  };
}

// =========================================================================
// COMPANY CRUD
// =========================================================================
export async function createCloudCompany(uid: string, company: CompanyAccount): Promise<void> {
  const safeId = sanitizeFirestoreId(company.id, 'comp');
  const path = `users/${uid}/companies/${safeId}`;
  try {
    await setDoc(doc(db, path), buildCompanyCreatePayload(uid, { ...company, id: safeId }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudCompanyProfile(uid: string, company: CompanyAccount): Promise<void> {
  const safeId = sanitizeFirestoreId(company.id, 'comp');
  const path = `users/${uid}/companies/${safeId}`;
  try {
    await updateDoc(doc(db, path), {
      name: (company.name || 'İsimsiz Şirket').trim().slice(0, 200),
      gridRow: Math.min(5000, Math.max(1, Math.trunc(Number(company.gridRow) || 1))),
      gridCol: Math.min(11, Math.max(1, Math.trunc(Number(company.gridCol) || 1))),
      phone: String(company.phone ?? '').slice(0, 50),
      taxNumber: String(company.taxNumber ?? '').slice(0, 50),
      taxOffice: String(company.taxOffice ?? '').slice(0, 100),
      address: String(company.address ?? '').slice(0, 500),
      notes: String(company.notes ?? '').slice(0, 2000),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCompanyColumns(uid: string, company: CompanyAccount): Promise<void> {
  const safeId = sanitizeFirestoreId(company.id, 'comp');
  const path = `users/${uid}/companies/${safeId}`;
  try {
    const updatePayload: Record<string, any> = {
      updatedAt: serverTimestamp()
    };
    if (company.customColumns !== undefined) {
      updatePayload.customColumns = cleanCustomColumns(company.customColumns);
    }
    if (company.invoiceColumnOrder !== undefined) {
      updatePayload.invoiceColumnOrder = company.invoiceColumnOrder
        .slice(0, 40)
        .map((s) => String(s).slice(0, 128));
    }
    if (company.paymentColumnOrder !== undefined) {
      updatePayload.paymentColumnOrder = company.paymentColumnOrder
        .slice(0, 40)
        .map((s) => String(s).slice(0, 128));
    }
    await updateDoc(doc(db, path), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCompanyWithRelations(
  uid: string,
  companyId: string,
  invoiceIds: string[],
  paymentIds: string[]
): Promise<void> {
  const safeCompanyId = sanitizeFirestoreId(companyId, 'comp');
  const path = `users/${uid}/companies/${safeCompanyId}`;
  try {
    const refsToDelete = [
      ...invoiceIds.map((id) => doc(db, `users/${uid}/invoices/${sanitizeFirestoreId(id, 'inv')}`)),
      ...paymentIds.map((id) => doc(db, `users/${uid}/payments/${sanitizeFirestoreId(id, 'pay')}`)),
      doc(db, path)
    ];

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = refsToDelete.slice(i, i + 400);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =========================================================================
// INVOICE CRUD & BATCH
// =========================================================================
export async function addCloudInvoice(uid: string, invoice: Invoice): Promise<void> {
  const safeId = sanitizeFirestoreId(invoice.id, 'inv');
  const path = `users/${uid}/invoices/${safeId}`;
  try {
    await setDoc(doc(db, path), buildInvoiceCreatePayload(uid, { ...invoice, id: safeId }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addCloudInvoicesBatch(uid: string, invoices: Invoice[]): Promise<void> {
  if (invoices.length === 0) return;
  const path = `users/${uid}/invoices`;
  try {
    for (let i = 0; i < invoices.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = invoices.slice(i, i + 400);
      chunk.forEach((inv) => {
        const safeId = sanitizeFirestoreId(inv.id, 'inv');
        batch.set(
          doc(db, `users/${uid}/invoices/${safeId}`),
          buildInvoiceCreatePayload(uid, { ...inv, id: safeId })
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudInvoice(uid: string, invoice: Invoice): Promise<void> {
  const safeId = sanitizeFirestoreId(invoice.id, 'inv');
  const path = `users/${uid}/invoices/${safeId}`;
  try {
    const safeAmount = Number.isFinite(Number(invoice.amount)) ? Number(invoice.amount) : 0;
    const payload: Record<string, any> = {
      date: (invoice.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
      invoiceNo: (invoice.invoiceNo || 'FATURA').trim().slice(0, 100) || 'FATURA',
      amount: safeAmount,
      description: String(invoice.description || '').slice(0, 1000),
      isReconciled: Boolean(invoice.isReconciled),
      updatedAt: serverTimestamp()
    };
    const cleaned = cleanMap(invoice.customFields);
    if (cleaned) {
      payload.customFields = cleaned;
    }
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudInvoice(uid: string, invoiceId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(invoiceId, 'inv');
  const path = `users/${uid}/invoices/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =========================================================================
// PAYMENT CRUD & BATCH
// =========================================================================
export async function addCloudPayment(uid: string, payment: Payment): Promise<void> {
  const safeId = sanitizeFirestoreId(payment.id, 'pay');
  const path = `users/${uid}/payments/${safeId}`;
  try {
    await setDoc(doc(db, path), buildPaymentCreatePayload(uid, { ...payment, id: safeId }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addCloudPaymentsBatch(uid: string, payments: Payment[]): Promise<void> {
  if (payments.length === 0) return;
  const path = `users/${uid}/payments`;
  try {
    for (let i = 0; i < payments.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = payments.slice(i, i + 400);
      chunk.forEach((pay) => {
        const safeId = sanitizeFirestoreId(pay.id, 'pay');
        batch.set(
          doc(db, `users/${uid}/payments/${safeId}`),
          buildPaymentCreatePayload(uid, { ...pay, id: safeId })
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudPayment(uid: string, payment: Payment): Promise<void> {
  const safeId = sanitizeFirestoreId(payment.id, 'pay');
  const path = `users/${uid}/payments/${safeId}`;
  try {
    const safeAmount = Number.isFinite(Number(payment.amount)) ? Number(payment.amount) : 0;
    const payload: Record<string, any> = {
      date: (payment.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
      amount: safeAmount,
      description: String(payment.description || '').slice(0, 1000),
      paymentMethod: normalizePaymentMethod(payment.paymentMethod),
      isReconciled: Boolean(payment.isReconciled),
      updatedAt: serverTimestamp()
    };
    const cleaned = cleanMap(payment.customFields);
    if (cleaned) {
      payload.customFields = cleaned;
    }
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPayment(uid: string, paymentId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(paymentId, 'pay');
  const path = `users/${uid}/payments/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =========================================================================
// FULL WORKSPACE REPLACE / MIGRATE / RESET
// =========================================================================
export async function replaceCloudWorkspace(
  uid: string,
  payload: {
    accounts: CompanyAccount[];
    invoices: Invoice[];
    payments: Payment[];
    settings?: AppSettings;
  }
): Promise<void> {
  const basePath = `users/${uid}`;
  try {
    // 1. Delete existing docs in payments, invoices, companies
    const [existingPayments, existingInvoices, existingCompanies] = await Promise.all([
      getDocs(query(collection(db, `${basePath}/payments`), where('ownerId', '==', uid), limit(3000))),
      getDocs(query(collection(db, `${basePath}/invoices`), where('ownerId', '==', uid), limit(3000))),
      getDocs(query(collection(db, `${basePath}/companies`), where('ownerId', '==', uid), limit(500)))
    ]);

    const deleteRefs = [
      ...existingPayments.docs.map((d) => d.ref),
      ...existingInvoices.docs.map((d) => d.ref),
      ...existingCompanies.docs.map((d) => d.ref)
    ];

    for (let i = 0; i < deleteRefs.length; i += 400) {
      const batch = writeBatch(db);
      deleteRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    // 2. Save settings if provided
    if (payload.settings) {
      await saveCloudSettings(uid, payload.settings);
    }

    // 3. Build company ID mapping for sanitized IDs
    const companyIdMap = new Map<string, string>();
    const safeCompanies = payload.accounts.map((acc) => {
      const safeId = sanitizeFirestoreId(acc.id, 'comp');
      companyIdMap.set(acc.id, safeId);
      return { ...acc, id: safeId };
    });

    // Write companies first so existsAfter/exists checks succeed cleanly even across multiple batches
    for (let i = 0; i < safeCompanies.length; i += 400) {
      const batch = writeBatch(db);
      safeCompanies.slice(i, i + 400).forEach((acc) => {
        batch.set(
          doc(db, `${basePath}/companies/${acc.id}`),
          buildCompanyCreatePayload(uid, acc)
        );
      });
      await batch.commit();
    }

    // Filter out any orphan invoices/payments whose company doesn't exist
    const validCompanyIds = new Set(safeCompanies.map((c) => c.id));

    const validInvoices = payload.invoices
      .map((inv) => ({
        ...inv,
        id: sanitizeFirestoreId(inv.id, 'inv'),
        companyId: companyIdMap.get(inv.companyId) || sanitizeFirestoreId(inv.companyId, 'comp')
      }))
      .filter((inv) => validCompanyIds.has(inv.companyId));

    for (let i = 0; i < validInvoices.length; i += 400) {
      const batch = writeBatch(db);
      validInvoices.slice(i, i + 400).forEach((inv) => {
        batch.set(
          doc(db, `${basePath}/invoices/${inv.id}`),
          buildInvoiceCreatePayload(uid, inv)
        );
      });
      await batch.commit();
    }

    const validPayments = payload.payments
      .map((pay) => ({
        ...pay,
        id: sanitizeFirestoreId(pay.id, 'pay'),
        companyId: companyIdMap.get(pay.companyId) || sanitizeFirestoreId(pay.companyId, 'comp')
      }))
      .filter((pay) => validCompanyIds.has(pay.companyId));

    for (let i = 0; i < validPayments.length; i += 400) {
      const batch = writeBatch(db);
      validPayments.slice(i, i + 400).forEach((pay) => {
        batch.set(
          doc(db, `${basePath}/payments/${pay.id}`),
          buildPaymentCreatePayload(uid, pay)
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function mergeLocalIntoCloud(
  uid: string,
  localData: {
    accounts: CompanyAccount[];
    invoices: Invoice[];
    payments: Payment[];
  }
): Promise<{ addedCompanies: number; addedInvoices: number; addedPayments: number }> {
  const basePath = `users/${uid}`;
  try {
    const [existingCompaniesSnap, existingInvoicesSnap, existingPaymentsSnap] = await Promise.all([
      getDocs(query(collection(db, `${basePath}/companies`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `${basePath}/invoices`), where('ownerId', '==', uid), limit(3000))),
      getDocs(query(collection(db, `${basePath}/payments`), where('ownerId', '==', uid), limit(3000)))
    ]);

    const existingCompanyIds = new Set(existingCompaniesSnap.docs.map((d) => d.id));
    const existingInvoiceIds = new Set(existingInvoicesSnap.docs.map((d) => d.id));
    const existingPaymentIds = new Set(existingPaymentsSnap.docs.map((d) => d.id));

    const newCompanies = localData.accounts
      .map((c) => ({ ...c, id: sanitizeFirestoreId(c.id, 'comp') }))
      .filter((c) => !existingCompanyIds.has(c.id));

    for (let i = 0; i < newCompanies.length; i += 400) {
      const batch = writeBatch(db);
      newCompanies.slice(i, i + 400).forEach((c) => {
        batch.set(doc(db, `${basePath}/companies/${c.id}`), buildCompanyCreatePayload(uid, c));
      });
      await batch.commit();
    }

    const allKnownCompanyIds = new Set([...existingCompanyIds, ...newCompanies.map((c) => c.id)]);

    const newInvoices = localData.invoices
      .map((inv) => ({
        ...inv,
        id: sanitizeFirestoreId(inv.id, 'inv'),
        companyId: sanitizeFirestoreId(inv.companyId, 'comp')
      }))
      .filter((inv) => !existingInvoiceIds.has(inv.id) && allKnownCompanyIds.has(inv.companyId));

    for (let i = 0; i < newInvoices.length; i += 400) {
      const batch = writeBatch(db);
      newInvoices.slice(i, i + 400).forEach((inv) => {
        batch.set(doc(db, `${basePath}/invoices/${inv.id}`), buildInvoiceCreatePayload(uid, inv));
      });
      await batch.commit();
    }

    const newPayments = localData.payments
      .map((pay) => ({
        ...pay,
        id: sanitizeFirestoreId(pay.id, 'pay'),
        companyId: sanitizeFirestoreId(pay.companyId, 'comp')
      }))
      .filter((pay) => !existingPaymentIds.has(pay.id) && allKnownCompanyIds.has(pay.companyId));

    for (let i = 0; i < newPayments.length; i += 400) {
      const batch = writeBatch(db);
      newPayments.slice(i, i + 400).forEach((pay) => {
        batch.set(doc(db, `${basePath}/payments/${pay.id}`), buildPaymentCreatePayload(uid, pay));
      });
      await batch.commit();
    }

    return {
      addedCompanies: newCompanies.length,
      addedInvoices: newInvoices.length,
      addedPayments: newPayments.length
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}
