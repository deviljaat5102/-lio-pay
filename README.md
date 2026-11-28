# LIO PAY

Independent payments/P2P product starter. This repository is a clean-room implementation; it does not reuse the uploaded APK's private code, branding, credentials, or backend.

## Workspace
- `apps/web`: customer-facing React + Vite web app
- `apps/admin`: React + Vite admin console starter
- `apps/mobile`: Capacitor Android wrapper configuration
- `apps/api`: Node.js API starter
- `docs/apk-analysis.md`: source APK inspection notes
- `docs/security-and-ledger.md`: security and ledger design constraints

## Requirements
Node.js 20+, npm 10+, Android Studio (for Android builds).

## Run
Install dependencies in each app separately. See each app's README.

## Important
Wallet balances and payment statuses must be backed by a verified ledger and provider callbacks. The starter intentionally contains no real-money transfer, UPI collection, KYC, or banking integration. Add only licensed/authorized providers after legal and compliance review. Never store raw card data, OTPs, passwords, or banking credentials in logs.
