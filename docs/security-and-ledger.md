# Security and ledger baseline

- Use a double-entry ledger; never update a displayed balance directly.
- Store monetary values as integer minor units (paise), with currency code.
- Every money movement needs an idempotency key and immutable audit trail.
- Payment status must be confirmed by an authorized provider callback/server-side verification, not a client screenshot or client-submitted UTR alone.
- Enforce role-based authorization on the server; admin actions require audit records and MFA.
- Use short-lived sessions, secure password hashing, rate limits, OTP expiry, and abuse controls.
- Never expose service-role keys or secrets in browser/mobile bundles.
- Keep KYC/AML, payment licensing, privacy, consumer-protection and RBI requirements under qualified legal/compliance review before enabling real money features.
