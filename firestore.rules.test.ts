/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Matches security_spec.md invariants against firestore.rules.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Unauthenticated Write',
    auth: null,
    path: 'users/userA/companies/comp-1',
    operation: 'create',
    payload: { id: 'comp-1', ownerId: 'userA', name: 'Test', gridRow: 1, gridCol: 1 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '2. Unverified Email Write',
    auth: { uid: 'userA', token: { email_verified: false } },
    path: 'users/userA/companies/comp-1',
    operation: 'create',
    payload: { id: 'comp-1', ownerId: 'userA', name: 'Test', gridRow: 1, gridCol: 1 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '3. Cross-Tenant Read/Write',
    auth: { uid: 'userB', token: { email_verified: true } },
    path: 'users/userA/companies/comp-1',
    operation: 'get',
    payload: null,
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '4. Identity Spoofing on Create',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/companies/comp-1',
    operation: 'create',
    payload: { id: 'comp-1', ownerId: 'userB', name: 'Spoofed', gridRow: 1, gridCol: 1 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '5. Ghost Field Injection',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/invoices/inv-1',
    operation: 'create',
    payload: {
      id: 'inv-1',
      ownerId: 'userA',
      companyId: 'comp-1',
      date: '2026-01-01',
      invoiceNo: 'FTR-1',
      amount: 100,
      description: 'Test',
      isAdmin: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '6. Orphaned Invoice Create',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/invoices/inv-orphan',
    operation: 'create',
    payload: {
      id: 'inv-orphan',
      ownerId: 'userA',
      companyId: 'comp-nonexistent',
      date: '2026-01-01',
      invoiceNo: 'FTR-2',
      amount: 100,
      description: 'Orphan'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '7. ID Poisoning',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/companies/bad$id..dot',
    operation: 'create',
    payload: { id: 'bad$id..dot', ownerId: 'userA', name: 'Bad', gridRow: 1, gridCol: 1 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '8. Client Timestamp Forgery',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/payments/pay-1',
    operation: 'create',
    payload: {
      id: 'pay-1',
      ownerId: 'userA',
      companyId: 'comp-1',
      date: '2026-01-01',
      amount: 50,
      description: 'Pay',
      paymentMethod: 'Nakit',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '9. Immutable Field Mutation',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/invoices/inv-1',
    operation: 'update',
    payload: { companyId: 'comp-2' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '10. String Flood (Denial of Wallet)',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/companies/comp-1',
    operation: 'update',
    payload: { notes: 'x'.repeat(5000) },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '11. Unbounded Array Flood',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/companies/comp-1',
    operation: 'update',
    payload: { customColumns: Array.from({ length: 50 }, (_, i) => ({ id: `c${i}` })) },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '12. Invalid Payment Method & Grid Bounds',
    auth: { uid: 'userA', token: { email_verified: true } },
    path: 'users/userA/payments/pay-2',
    operation: 'create',
    payload: {
      id: 'pay-2',
      ownerId: 'userA',
      companyId: 'comp-1',
      date: '2026-01-01',
      amount: 100,
      description: 'Invalid',
      paymentMethod: 'Crypto'
    },
    expected: 'PERMISSION_DENIED'
  }
];
