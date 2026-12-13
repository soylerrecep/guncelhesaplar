/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Cloud, X } from 'lucide-react';
import {
  CompanyAccount,
  Invoice,
  Payment,
  CompanySummary,
  DatabaseState,
  AppSettings
} from './types';
import {
  loadDatabaseState,
  saveDatabaseState,
  createAutoSnapshot
} from './services/storageService';
import {
  ensureCloudWorkspace,
  saveCloudSettings,
  checkCloudHasData,
  getCloudWorkspaceCounts,
  subscribeCloudWorkspace,
  createCloudCompany,
  updateCloudCompanyProfile,
  updateCloudCompanyColumns,
  deleteCloudCompanyWithRelations,
  addCloudInvoice,
  addCloudInvoicesBatch,
  updateCloudInvoice,
  deleteCloudInvoice,
  addCloudPayment,
  addCloudPaymentsBatch,
  updateCloudPayment,
  deleteCloudPayment,
  replaceCloudWorkspace,
  mergeLocalIntoCloud
} from './services/cloudSyncService';
import { useFirebase } from './contexts/FirebaseContext';
import { HeaderBar } from './components/HeaderBar';
import { TotalDebtDisplay } from './components/TotalDebtDisplay';
import { CompanyGrid } from './components/CompanyGrid';
import { CompanyListView } from './components/CompanyListView';
import { CompanyDetail } from './components/CompanyDetail';
import { BackupModal } from './components/BackupModal';
import { CompanyModal } from './components/CompanyModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { CloudSyncModal, SyncConflictInfo } from './components/CloudSyncModal';

const SYNCED_UID_KEY = 'cari_cloud_synced_uid';

export default function App() {
  const { user, authReady, syncStatus, setSyncStatus } = useFirebase();
  const [dbState, setDbState] = useState<DatabaseState>(() => loadDatabaseState());
  const dbStateRef = useRef<DatabaseState>(dbState);
  useEffect(() => {
    dbStateRef.current = dbState;
  }, [dbState]);

  const unsubCloudRef = useRef<(() => void) | null>(null);
  const prevUserUidRef = useRef<string | null>(null);

  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeFilter, setActiveFilter] = useState<'all' | 'debt' | 'credit' | 'zero'>('all');

  // Modals
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isCloudSyncModalOpen, setIsCloudSyncModalOpen] = useState(false);
  const [syncConflict, setSyncConflict] = useState<SyncConflictInfo | null>(null);
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);
  const [hideSyncBanner, setHideSyncBanner] = useState(
    () => sessionStorage.getItem('cari_hide_sync_banner') === '1'
  );
  const [companyModalData, setCompanyModalData] = useState<{
    isOpen: boolean;
    company?: CompanyAccount;
    suggestedRow?: number;
    suggestedCol?: number;
  }>({ isOpen: false });

  // Confirmation Modal
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDanger?: boolean;
    requiredPassword?: string;
    passwordPlaceholder?: string;
    action: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    action: () => {}
  });

  // Attach real-time Firestore listeners for cross-device sync
  const attachCloudListener = useCallback(
    (uid: string) => {
      if (unsubCloudRef.current) {
        unsubCloudRef.current();
        unsubCloudRef.current = null;
      }

      setSyncErrorMessage(null);
      unsubCloudRef.current = subscribeCloudWorkspace(uid, {
        onSettings: (settings) => {
          setDbState((prev) => {
            const next: DatabaseState = { ...prev, settings };
            saveDatabaseState(next);
            return next;
          });
          setSyncStatus('synced');
        },
        onCompanies: (companies) => {
          setDbState((prev) => {
            const next: DatabaseState = { ...prev, accounts: companies };
            saveDatabaseState(next);
            return next;
          });
          setSyncStatus('synced');
        },
        onInvoices: (invoices) => {
          setDbState((prev) => {
            const next: DatabaseState = { ...prev, invoices };
            saveDatabaseState(next);
            return next;
          });
          setSyncStatus('synced');
        },
        onPayments: (payments) => {
          setDbState((prev) => {
            const next: DatabaseState = { ...prev, payments };
            saveDatabaseState(next);
            return next;
          });
          setSyncStatus('synced');
        },
        onError: (err) => {
          setSyncStatus('error');
          setSyncErrorMessage(err.message);
        }
      });
    },
    [setSyncStatus]
  );

  // Auth lifecycle & initial cloud sync / migration
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      if (prevUserUidRef.current) {
        localStorage.removeItem(SYNCED_UID_KEY);
      }
      prevUserUidRef.current = null;
      if (unsubCloudRef.current) {
        unsubCloudRef.current();
        unsubCloudRef.current = null;
      }
      setSyncConflict(null);
      setSyncErrorMessage(null);
      return;
    }

    prevUserUidRef.current = user.uid;

    if (!user.emailVerified) {
      setSyncStatus('error');
      setSyncErrorMessage('Google hesabınızın e-posta adresi doğrulanmamış.');
      return;
    }

    let cancelled = false;

    const initCloudSync = async () => {
      setSyncStatus('connecting');
      setSyncErrorMessage(null);
      try {
        const currentLocal = dbStateRef.current;
        await ensureCloudWorkspace(user.uid, currentLocal.settings);
        if (cancelled) return;

        const previouslySyncedUid = localStorage.getItem(SYNCED_UID_KEY);
        const localHasData =
          currentLocal.accounts.length > 0 ||
          currentLocal.invoices.length > 0 ||
          currentLocal.payments.length > 0;

        if (previouslySyncedUid === user.uid) {
          attachCloudListener(user.uid);
          return;
        }

        const cloudHasData = await checkCloudHasData(user.uid);
        if (cancelled) return;

        if (!cloudHasData && localHasData) {
          // First-time sign-in on Windows PC with existing records -> auto-upload to cloud
          setSyncStatus('syncing');
          await replaceCloudWorkspace(user.uid, {
            accounts: currentLocal.accounts,
            invoices: currentLocal.invoices,
            payments: currentLocal.payments,
            settings: currentLocal.settings
          });
          if (cancelled) return;
          localStorage.setItem(SYNCED_UID_KEY, user.uid);
          attachCloudListener(user.uid);
        } else if (cloudHasData && !localHasData) {
          // Fresh device (e.g. mobile PWA) -> hydrate straight from cloud
          localStorage.setItem(SYNCED_UID_KEY, user.uid);
          attachCloudListener(user.uid);
        } else if (cloudHasData && localHasData) {
          // Both devices have records -> ask user how to resolve safely
          const cloudCounts = await getCloudWorkspaceCounts(user.uid);
          if (cancelled) return;
          setSyncConflict({
            localCounts: {
              companies: currentLocal.accounts.length,
              invoices: currentLocal.invoices.length,
              payments: currentLocal.payments.length
            },
            cloudCounts
          });
          setIsCloudSyncModalOpen(true);
          setSyncStatus('disconnected');
        } else {
          localStorage.setItem(SYNCED_UID_KEY, user.uid);
          attachCloudListener(user.uid);
        }
      } catch (err: any) {
        if (!cancelled) {
          setSyncStatus('error');
          setSyncErrorMessage(err?.message || 'Bulut bağlantısı başlatılamadı.');
        }
      }
    };

    initCloudSync();

    return () => {
      cancelled = true;
      if (unsubCloudRef.current) {
        unsubCloudRef.current();
        unsubCloudRef.current = null;
      }
    };
  }, [authReady, user, attachCloudListener, setSyncStatus]);

  // Helper to push mutations to Firestore whenever signed in & conflict-free
  const runCloudSync = useCallback(
    async (task: (uid: string) => Promise<void>) => {
      if (!user || !user.emailVerified || syncConflict) return;
      setSyncStatus('syncing');
      setSyncErrorMessage(null);
      try {
        await task(user.uid);
        setSyncStatus('synced');
      } catch (err: any) {
        console.error('Cloud sync write error:', err);
        setSyncStatus('error');
        setSyncErrorMessage(err?.message || 'Veri buluta kaydedilirken hata oluştu.');
      }
    },
    [user, syncConflict, setSyncStatus]
  );

  // Conflict resolution & manual upload handlers
  const handleResolveConflict = async (choice: 'use_cloud' | 'merge' | 'upload_local') => {
    if (!user || !user.emailVerified) return;
    const currentLocal = dbStateRef.current;
    setSyncStatus('syncing');
    setSyncErrorMessage(null);
    try {
      if (choice === 'use_cloud') {
        createAutoSnapshot(currentLocal, 'Buluttan İndirme Öncesi Yerel Yedek');
        setSyncConflict(null);
        localStorage.setItem(SYNCED_UID_KEY, user.uid);
        attachCloudListener(user.uid);
      } else if (choice === 'merge') {
        createAutoSnapshot(currentLocal, 'Birleştirme Öncesi Yerel Yedek');
        await mergeLocalIntoCloud(user.uid, {
          accounts: currentLocal.accounts,
          invoices: currentLocal.invoices,
          payments: currentLocal.payments
        });
        setSyncConflict(null);
        localStorage.setItem(SYNCED_UID_KEY, user.uid);
        attachCloudListener(user.uid);
      } else {
        await replaceCloudWorkspace(user.uid, {
          accounts: currentLocal.accounts,
          invoices: currentLocal.invoices,
          payments: currentLocal.payments,
          settings: currentLocal.settings
        });
        setSyncConflict(null);
        localStorage.setItem(SYNCED_UID_KEY, user.uid);
        attachCloudListener(user.uid);
      }
    } catch (err: any) {
      setSyncStatus('error');
      setSyncErrorMessage(err?.message || 'Senkronizasyon işlemi başarısız oldu.');
    }
  };

  const handleForceUploadLocal = async () => {
    if (!user || !user.emailVerified) return;
    const currentLocal = dbStateRef.current;
    setSyncStatus('syncing');
    setSyncErrorMessage(null);
    try {
      await replaceCloudWorkspace(user.uid, {
        accounts: currentLocal.accounts,
        invoices: currentLocal.invoices,
        payments: currentLocal.payments,
        settings: currentLocal.settings
      });
      localStorage.setItem(SYNCED_UID_KEY, user.uid);
      setSyncStatus('synced');
    } catch (err: any) {
      setSyncStatus('error');
      setSyncErrorMessage(err?.message || 'Yerel veriler buluta aktarılamadı.');
    }
  };

  // Global hotkeys (Escape key)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmModalState.isOpen) {
          setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        } else if (isCloudSyncModalOpen) {
          setIsCloudSyncModalOpen(false);
        } else if (isSettingsModalOpen) {
          setIsSettingsModalOpen(false);
        } else if (isBackupModalOpen) {
          setIsBackupModalOpen(false);
        } else if (companyModalData.isOpen) {
          setCompanyModalData({ isOpen: false });
        } else if (selectedCompanyId) {
          setSelectedCompanyId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    confirmModalState.isOpen,
    isCloudSyncModalOpen,
    isSettingsModalOpen,
    isBackupModalOpen,
    companyModalData.isOpen,
    selectedCompanyId
  ]);

  // Max row currently in use
  const maxRowInUse = useMemo(() => {
    return dbState.accounts.reduce((max, a) => Math.max(max, a.gridRow), 4);
  }, [dbState.accounts]);

  // Filter invoices and payments by Fiscal Year if specified (0 means All Years)
  const activeYear = dbState.settings?.fiscalYear || 0;

  const relevantInvoices = useMemo(() => {
    if (!activeYear || activeYear === 0) return dbState.invoices;
    const yearPrefix = `${activeYear}-`;
    return dbState.invoices.filter((i) => i.date.startsWith(yearPrefix));
  }, [dbState.invoices, activeYear]);

  const relevantPayments = useMemo(() => {
    if (!activeYear || activeYear === 0) return dbState.payments;
    const yearPrefix = `${activeYear}-`;
    return dbState.payments.filter((p) => p.date.startsWith(yearPrefix));
  }, [dbState.payments, activeYear]);

  // Calculate Company Summaries & Balances
  const summaries: CompanySummary[] = useMemo(() => {
    return dbState.accounts.map((company) => {
      const companyInvoices = relevantInvoices.filter((i) => i.companyId === company.id);
      const companyPayments = relevantPayments.filter((p) => p.companyId === company.id);

      const totalInvoices = companyInvoices.reduce((sum, inv) => sum + inv.amount, 0);
      const totalPayments = companyPayments.reduce((sum, pay) => sum + pay.amount, 0);
      const balance = Number((totalInvoices - totalPayments).toFixed(2));

      let status: 'debt' | 'credit' | 'zero' = 'zero';
      if (balance > 0.005) status = 'debt';
      else if (balance < -0.005) status = 'credit';

      return {
        company,
        totalInvoices,
        totalPayments,
        balance,
        status
      };
    });
  }, [dbState.accounts, relevantInvoices, relevantPayments]);

  // Total Positive Debt Calculation: Only companies with balance > 0
  const { totalPositiveDebt, totalNegativeCredit, debtCount, creditCount, zeroCount } = useMemo(() => {
    let positiveDebt = 0;
    let negativeCredit = 0;
    let debt = 0;
    let credit = 0;
    let zero = 0;

    for (const s of summaries) {
      if (s.balance > 0.005) {
        positiveDebt += s.balance;
        debt++;
      } else if (s.balance < -0.005) {
        negativeCredit += s.balance;
        credit++;
      } else {
        zero++;
      }
    }

    return {
      totalPositiveDebt: Number(positiveDebt.toFixed(2)),
      totalNegativeCredit: Number(negativeCredit.toFixed(2)),
      debtCount: debt,
      creditCount: credit,
      zeroCount: zero
    };
  }, [summaries]);

  // Currently selected company for detail view
  const selectedCompany = useMemo(() => {
    if (!selectedCompanyId) return null;
    return dbState.accounts.find((a) => a.id === selectedCompanyId) || null;
  }, [selectedCompanyId, dbState.accounts]);

  // Selected Company's Invoices and Payments (Sorted Chronologically: Oldest to Newest)
  const selectedInvoices = useMemo(() => {
    if (!selectedCompanyId) return [];
    return dbState.invoices
      .filter((i) => i.companyId === selectedCompanyId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.createdAt.localeCompare(b.createdAt));
  }, [selectedCompanyId, dbState.invoices]);

  const selectedPayments = useMemo(() => {
    if (!selectedCompanyId) return [];
    return dbState.payments
      .filter((p) => p.companyId === selectedCompanyId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.createdAt.localeCompare(b.createdAt));
  }, [selectedCompanyId, dbState.payments]);

  // Invoice Handlers
  const handleAddInvoice = (newInvData: Omit<Invoice, 'id' | 'createdAt'>) => {
    const newInvoice: Invoice = {
      ...newInvData,
      id: `inv-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      createdAt: new Date().toISOString()
    };
    setDbState((prevState) => {
      const updatedInvoices = [newInvoice, ...prevState.invoices];
      const newState: DatabaseState = {
        ...prevState,
        invoices: updatedInvoices
      };
      saveDatabaseState(newState, `Yeni Fatura Eklendi (${newInvoice.invoiceNo})`);
      return newState;
    });
    void runCloudSync((uid) => addCloudInvoice(uid, newInvoice));
  };

  // Batch Invoice Addition (for Excel bulk import)
  const handleAddInvoices = (newInvoicesData: Array<Omit<Invoice, 'id' | 'createdAt'>>) => {
    if (newInvoicesData.length === 0) return;
    const now = Date.now();
    const newInvoices: Invoice[] = newInvoicesData.map((data, index) => ({
      ...data,
      id: `inv-${now}-${index}-${Math.floor(Math.random() * 10000)}`,
      createdAt: new Date(now + index).toISOString()
    }));

    setDbState((prevState) => {
      const newState: DatabaseState = {
        ...prevState,
        invoices: [...newInvoices, ...prevState.invoices]
      };
      saveDatabaseState(newState, `${newInvoices.length} Adet Fatura Topluca Eklendi`);
      return newState;
    });
    void runCloudSync((uid) => addCloudInvoicesBatch(uid, newInvoices));
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    setDbState((prevState) => {
      const invToDelete = prevState.invoices.find((i) => i.id === invoiceId);
      const updatedInvoices = prevState.invoices.filter((i) => i.id !== invoiceId);
      const newState: DatabaseState = {
        ...prevState,
        invoices: updatedInvoices
      };
      saveDatabaseState(newState, `Fatura Silindi (${invToDelete?.invoiceNo || invoiceId})`);
      return newState;
    });
    void runCloudSync((uid) => deleteCloudInvoice(uid, invoiceId));
  };

  const handleUpdateInvoice = (updatedInvoice: Invoice) => {
    setDbState((prevState) => {
      const updatedInvoices = prevState.invoices.map((inv) =>
        inv.id === updatedInvoice.id ? updatedInvoice : inv
      );
      const newState: DatabaseState = {
        ...prevState,
        invoices: updatedInvoices
      };
      saveDatabaseState(newState, `Fatura Güncellendi (${updatedInvoice.invoiceNo})`);
      return newState;
    });
    void runCloudSync((uid) => updateCloudInvoice(uid, updatedInvoice));
  };

  // Payment Handlers
  const handleAddPayment = (newPayData: Omit<Payment, 'id' | 'createdAt'>) => {
    const newPayment: Payment = {
      ...newPayData,
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      createdAt: new Date().toISOString()
    };
    setDbState((prevState) => {
      const updatedPayments = [newPayment, ...prevState.payments];
      const newState: DatabaseState = {
        ...prevState,
        payments: updatedPayments
      };
      saveDatabaseState(newState, `Yeni Ödeme Kaydedildi (${newPayment.amount} ${prevState.settings?.currency || '₺'})`);
      return newState;
    });
    void runCloudSync((uid) => addCloudPayment(uid, newPayment));
  };

  // Batch Payment Addition (for Excel bulk import)
  const handleAddPayments = (newPaymentsData: Array<Omit<Payment, 'id' | 'createdAt'>>) => {
    if (newPaymentsData.length === 0) return;
    const now = Date.now();
    const newPayments: Payment[] = newPaymentsData.map((data, index) => ({
      ...data,
      id: `pay-${now}-${index}-${Math.floor(Math.random() * 10000)}`,
      createdAt: new Date(now + index).toISOString()
    }));

    setDbState((prevState) => {
      const newState: DatabaseState = {
        ...prevState,
        payments: [...newPayments, ...prevState.payments]
      };
      saveDatabaseState(newState, `${newPayments.length} Adet Ödeme Topluca Eklendi`);
      return newState;
    });
    void runCloudSync((uid) => addCloudPaymentsBatch(uid, newPayments));
  };

  const handleDeletePayment = (paymentId: string) => {
    setDbState((prevState) => {
      const updatedPayments = prevState.payments.filter((p) => p.id !== paymentId);
      const newState: DatabaseState = {
        ...prevState,
        payments: updatedPayments
      };
      saveDatabaseState(newState, 'Ödeme Kaydı Silindi');
      return newState;
    });
    void runCloudSync((uid) => deleteCloudPayment(uid, paymentId));
  };

  const handleUpdatePayment = (updatedPayment: Payment) => {
    setDbState((prevState) => {
      const updatedPayments = prevState.payments.map((p) =>
        p.id === updatedPayment.id ? updatedPayment : p
      );
      const newState: DatabaseState = {
        ...prevState,
        payments: updatedPayments
      };
      saveDatabaseState(newState, `Ödeme Kaydı Güncellendi (${updatedPayment.amount})`);
      return newState;
    });
    void runCloudSync((uid) => updateCloudPayment(uid, updatedPayment));
  };

  // Company Handlers
  const handleSaveCompany = (companyData: {
    id?: string;
    name: string;
    gridRow: number;
    gridCol: number;
    phone?: string;
    taxNumber?: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    let updatedAccounts: CompanyAccount[];
    let createdCompany: CompanyAccount | null = null;
    let editedCompany: CompanyAccount | null = null;

    if (companyData.id) {
      updatedAccounts = dbState.accounts.map((a) => {
        if (a.id === companyData.id) {
          editedCompany = {
            ...a,
            ...companyData,
            updatedAt: now
          };
          return editedCompany;
        }
        return a;
      });
    } else {
      createdCompany = {
        id: `comp-${Date.now()}`,
        name: companyData.name,
        gridRow: companyData.gridRow,
        gridCol: companyData.gridCol,
        phone: companyData.phone,
        taxNumber: companyData.taxNumber,
        notes: companyData.notes,
        createdAt: now,
        updatedAt: now
      };
      updatedAccounts = [...dbState.accounts, createdCompany];
    }

    const newState: DatabaseState = {
      ...dbState,
      accounts: updatedAccounts
    };
    setDbState(newState);
    saveDatabaseState(newState, `Şirket Kaydedildi (${companyData.name})`);

    if (createdCompany) {
      const compToCreate = createdCompany;
      void runCloudSync((uid) => createCloudCompany(uid, compToCreate));
    } else if (editedCompany) {
      const compToUpdate = editedCompany;
      void runCloudSync((uid) => updateCloudCompanyProfile(uid, compToUpdate));
    }
  };

  const handleUpdateCompany = (updatedCompany: CompanyAccount) => {
    const existing = dbStateRef.current.accounts.find((a) => a.id === updatedCompany.id);
    const updatedAccounts = dbState.accounts.map((a) =>
      a.id === updatedCompany.id ? updatedCompany : a
    );
    const newState: DatabaseState = {
      ...dbState,
      accounts: updatedAccounts
    };
    setDbState(newState);
    saveDatabaseState(newState, `Şirket Güncellendi (${updatedCompany.name})`);

    const columnsChanged =
      !existing ||
      updatedCompany.customColumns !== existing.customColumns ||
      updatedCompany.invoiceColumnOrder !== existing.invoiceColumnOrder ||
      updatedCompany.paymentColumnOrder !== existing.paymentColumnOrder;

    const profileChanged =
      !existing ||
      updatedCompany.name !== existing.name ||
      updatedCompany.gridRow !== existing.gridRow ||
      updatedCompany.gridCol !== existing.gridCol ||
      updatedCompany.phone !== existing.phone ||
      updatedCompany.taxNumber !== existing.taxNumber ||
      updatedCompany.taxOffice !== existing.taxOffice ||
      updatedCompany.address !== existing.address ||
      updatedCompany.notes !== existing.notes;

    void runCloudSync(async (uid) => {
      if (columnsChanged) {
        await updateCloudCompanyColumns(uid, updatedCompany);
      }
      if (profileChanged) {
        await updateCloudCompanyProfile(uid, updatedCompany);
      }
    });
  };

  const handleDeleteCompany = (companyId: string) => {
    const comp = dbState.accounts.find((a) => a.id === companyId);
    const invoiceIds = dbState.invoices
      .filter((i) => i.companyId === companyId)
      .map((i) => i.id);
    const paymentIds = dbState.payments
      .filter((p) => p.companyId === companyId)
      .map((p) => p.id);

    const updatedAccounts = dbState.accounts.filter((a) => a.id !== companyId);
    const updatedInvoices = dbState.invoices.filter((i) => i.companyId !== companyId);
    const updatedPayments = dbState.payments.filter((p) => p.companyId !== companyId);

    const newState: DatabaseState = {
      ...dbState,
      accounts: updatedAccounts,
      invoices: updatedInvoices,
      payments: updatedPayments
    };
    setDbState(newState);
    if (selectedCompanyId === companyId) {
      setSelectedCompanyId(null);
    }
    saveDatabaseState(newState, `Şirket Silindi (${comp?.name || companyId})`);

    void runCloudSync((uid) =>
      deleteCloudCompanyWithRelations(uid, companyId, invoiceIds, paymentIds)
    );
  };

  // Settings Handlers
  const handleSaveSettings = (newSettings: AppSettings) => {
    const newState: DatabaseState = {
      ...dbState,
      settings: newSettings
    };
    setDbState(newState);
    saveDatabaseState(newState, 'Ayarlar Güncellendi');
    void runCloudSync((uid) => saveCloudSettings(uid, newSettings));
  };

  // Reset all data completely (0 companies, 0 balance) - Protected with password 363696
  const handleResetAllData = () => {
    setConfirmModalState({
      isOpen: true,
      title: 'Tüm Şirket Kayıtlarını Sıfırla',
      message: 'Programdaki tüm kayıtlı şirketler, faturalar, ödemeler ve bakiyeler tamamen silinecektir. Sıfırlamadan hemen önce otomatik bir güvenlik yedeği alınacaktır. Bu işlemi onaylamak için lütfen sıfırlama şifresini giriniz:',
      requiredPassword: '363696',
      passwordPlaceholder: 'Sıfırlama şifresini giriniz...',
      confirmLabel: 'Şifreyi Doğrula ve Sıfırla',
      isDanger: true,
      action: () => {
        const current = dbStateRef.current;
        createAutoSnapshot(current, 'Sıfırlama Öncesi Güvenlik Yedeği');
        const emptyState: DatabaseState = {
          accounts: [],
          invoices: [],
          payments: [],
          settings: current.settings,
          snapshots: current.snapshots,
          lastBackupDate: new Date().toISOString()
        };
        setDbState(emptyState);
        saveDatabaseState(emptyState, 'Tüm Veriler Sıfırlandı');
        setSelectedCompanyId(null);
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        setIsSettingsModalOpen(false);
        void runCloudSync((uid) =>
          replaceCloudWorkspace(uid, {
            accounts: [],
            invoices: [],
            payments: [],
            settings: current.settings
          })
        );
      }
    });
  };

  // Restore State from SQL/JSON Backup
  const handleRestoreState = (
    restored: { accounts: any[]; invoices: any[]; payments: any[]; settings?: AppSettings },
    label: string
  ) => {
    // Safety Snapshot before applying restore
    createAutoSnapshot(dbState, 'Geri Yükleme Öncesi Güvenlik Yedeği');

    const nextSettings = restored.settings || dbState.settings;
    const newState: DatabaseState = {
      ...dbState,
      accounts: restored.accounts,
      invoices: restored.invoices,
      payments: restored.payments,
      settings: nextSettings,
      lastBackupDate: new Date().toISOString()
    };
    setDbState(newState);
    saveDatabaseState(newState, label);
    if (selectedCompanyId) {
      setSelectedCompanyId(null);
    }
    void runCloudSync((uid) =>
      replaceCloudWorkspace(uid, {
        accounts: restored.accounts,
        invoices: restored.invoices,
        payments: restored.payments,
        settings: nextSettings
      })
    );
  };

  return (
    <div className="min-h-screen bg-[#242b35] text-slate-100 flex flex-col font-sans select-text overflow-x-hidden">
      {/* If a company is selected, show detail view */}
      {selectedCompany ? (
        <CompanyDetail
          company={selectedCompany}
          invoices={selectedInvoices}
          payments={selectedPayments}
          settings={dbState.settings}
          onBack={() => setSelectedCompanyId(null)}
          onAddInvoice={handleAddInvoice}
          onAddInvoices={handleAddInvoices}
          onDeleteInvoice={handleDeleteInvoice}
          onUpdateInvoice={handleUpdateInvoice}
          onAddPayment={handleAddPayment}
          onAddPayments={handleAddPayments}
          onDeletePayment={handleDeletePayment}
          onUpdatePayment={handleUpdatePayment}
          onEditCompany={(comp) =>
            setCompanyModalData({ isOpen: true, company: comp })
          }
          onUpdateCompany={handleUpdateCompany}
        />
      ) : (
        /* Homepage View */
        <>
          <HeaderBar
            settings={dbState.settings}
            onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
            onOpenBackupModal={() => setIsBackupModalOpen(true)}
            onOpenAddCompanyModal={() =>
              setCompanyModalData({
                isOpen: true,
                suggestedRow: maxRowInUse ? (summaries.length % 11 === 0 ? maxRowInUse + 1 : maxRowInUse) : 1,
                suggestedCol: (summaries.length % 11) + 1
              })
            }
            onOpenCloudSyncModal={() => setIsCloudSyncModalOpen(true)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            viewMode={viewMode}
            onToggleViewMode={setViewMode}
          />

          {/* Compact Cloud Sync Invitation Banner (when signed out) */}
          {authReady && !user && !hideSyncBanner && (
            <div className="bg-sky-950/60 border-b border-sky-800/70 px-3 sm:px-4 py-2 text-xs text-sky-100">
              <div className="max-w-[1700px] mx-auto flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="hidden sm:inline">
                    Windows bilgisayarınız ve cep telefonunuz arasında verileri anlık senkronize etmek için Google hesabınızla bağlanın.
                  </span>
                  <span className="sm:hidden truncate text-[11px]">
                    PC ↔ Telefon senkronizasyonu için bağlanın.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCloudSyncModalOpen(true)}
                    className="px-2.5 sm:px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded-lg text-[11px] sm:text-xs cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Bağlan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHideSyncBanner(true);
                      sessionStorage.setItem('cari_hide_sync_banner', '1');
                    }}
                    className="p-1 text-sky-300 hover:text-white rounded cursor-pointer"
                    title="Gizle"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="flex-1 flex flex-col pb-16 md:pb-0">
            {/* Top Center Total Debt Display */}
            <TotalDebtDisplay
              totalPositiveDebt={totalPositiveDebt}
              totalNegativeCredit={totalNegativeCredit}
              debtCompanyCount={debtCount}
              creditCompanyCount={creditCount}
              zeroCompanyCount={zeroCount}
              currency={dbState.settings?.currency || '₺'}
              fiscalYear={dbState.settings?.fiscalYear || 2026}
              onFilterClick={(filter) => setActiveFilter(filter)}
              activeFilter={activeFilter}
            />

            {/* Grid or List View */}
            {viewMode === 'grid' ? (
              <CompanyGrid
                summaries={summaries}
                onSelectCompany={(comp) => setSelectedCompanyId(comp.id)}
                onAddCompanyAtSlot={(row, col) =>
                  setCompanyModalData({ isOpen: true, suggestedRow: row, suggestedCol: col })
                }
                searchQuery={searchQuery}
                activeFilter={activeFilter}
                currency={dbState.settings?.currency || '₺'}
              />
            ) : (
              <CompanyListView
                summaries={summaries}
                onSelectCompany={(comp) => setSelectedCompanyId(comp.id)}
                searchQuery={searchQuery}
                currency={dbState.settings?.currency || '₺'}
              />
            )}
          </main>

          {/* Clean Footer Bar (Desktop; Mobile uses bottom thumb nav bar) */}
          <footer className="hidden md:flex bg-[#181d24] border-t border-slate-700/80 px-6 py-2.5 text-center text-[11px] text-slate-400 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-300">
                {dbState.settings.mainCompanyName}
              </span>
              <span>·</span>
              <span className="text-slate-400 font-mono">
                {dbState.accounts.length} Şirket Kayıtlı
              </span>
              <span>·</span>
              <span className="text-slate-400 font-mono">
                {dbState.invoices.length} Fatura / {dbState.payments.length} Ödeme
              </span>
            </div>

            <div className="flex items-center gap-3">
              {user && user.emailVerified ? (
                <button
                  type="button"
                  onClick={() => setIsCloudSyncModalOpen(true)}
                  className={`cursor-pointer hover:underline ${
                    syncStatus === 'error'
                      ? 'text-rose-400'
                      : syncStatus === 'syncing' || syncStatus === 'connecting'
                      ? 'text-sky-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {syncStatus === 'error'
                    ? '● Bulut Senkron Hatası'
                    : syncStatus === 'syncing' || syncStatus === 'connecting'
                    ? '● Bulut Eşitleniyor...'
                    : '● Bulut Senkronize (PC ↔ Telefon)'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCloudSyncModalOpen(true)}
                  className="text-amber-300 hover:underline cursor-pointer"
                >
                  ● Yerel Mod (Buluta Bağlan)
                </button>
              )}
              <span>·</span>
              <button
                onClick={() => setIsSettingsModalOpen(true)}
                className="hover:text-white underline cursor-pointer"
              >
                Ayarlar (Ctrl+,)
              </button>
              <span>·</span>
              <button
                onClick={() => setIsBackupModalOpen(true)}
                className="hover:text-white underline cursor-pointer"
              >
                Yedek Al (Ctrl+S)
              </button>
            </div>
          </footer>
        </>
      )}

      {/* Cloud Sync Modal (PC <-> Phone) */}
      <CloudSyncModal
        isOpen={isCloudSyncModalOpen}
        onClose={() => setIsCloudSyncModalOpen(false)}
        localCounts={{
          companies: dbState.accounts.length,
          invoices: dbState.invoices.length,
          payments: dbState.payments.length
        }}
        syncConflict={syncConflict}
        onResolveConflict={handleResolveConflict}
        onForceUploadLocal={handleForceUploadLocal}
        syncErrorMessage={syncErrorMessage}
      />

      {/* Settings Modal (Yıl Seçimi, Ana Şirket vb.) */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={dbState.settings}
        onSaveSettings={handleSaveSettings}
        onResetAllData={handleResetAllData}
      />

      {/* Backup and SQL Management Modal */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        state={dbState}
        onRestoreState={handleRestoreState}
        onResetToDefault={handleResetAllData}
      />

      {/* Company Add / Edit Modal */}
      <CompanyModal
        isOpen={companyModalData.isOpen}
        onClose={() => setCompanyModalData({ isOpen: false })}
        onSave={handleSaveCompany}
        onDelete={handleDeleteCompany}
        maxRowInUse={maxRowInUse}
        initialData={{
          company: companyModalData.company,
          suggestedRow: companyModalData.suggestedRow,
          suggestedCol: companyModalData.suggestedCol
        }}
      />

      {/* Global In-App Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModalState.isOpen}
        title={confirmModalState.title}
        message={confirmModalState.message}
        confirmLabel={confirmModalState.confirmLabel}
        cancelLabel={confirmModalState.cancelLabel}
        isDanger={confirmModalState.isDanger}
        requiredPassword={confirmModalState.requiredPassword}
        passwordPlaceholder={confirmModalState.passwordPlaceholder}
        onConfirm={confirmModalState.action}
        onCancel={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
