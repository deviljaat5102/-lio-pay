# Uploaded APK analysis (static inspection)

File inspected: `Airwallex Updated.apk` (35 MB).

## Confirmed from archive
- Android package contains `assets/public/assets/index-CVMZi8sX.js` (~474 KB) and `index-CKXErF3w.css` (~75 KB).
- The web bundle is a React application packaged for Android with a Capacitor/native bridge asset.
- Static bundle contains an API base URL `https://ailwx.cfd/api`.
- Static bundle contains route/API strings for:
  - `/auth/login`, `/auth/signup`, `/auth/change-password`, `/auth/reset-password`, `/auth/send-otp`
  - `/user/profile`, `/user/pin`, `/user/task`, `/user/claim-newbie`
  - `/user/p2p-requests`, `/orders`, `/orders/check-status`, `/orders/utr`
  - `/bank`, `/user/team`, `/user/transactions`, `/user/username`
  - `/withdrawals`, `/user/register-fcm`
- Static bundle also references `/api/sliders` and `/api/settings`.

## Limits
This is static string extraction, not runtime testing. It does not establish that every endpoint works, reveal server-side business logic, prove the operator's identity, or verify payment settlement. The referenced host is treated as untrusted. Do not send credentials or funds to it.

## Rebuild approach
Implement comparable product categories and familiar interaction patterns with original LIO PAY design and an independent backend. Do not copy proprietary source code, logos, secrets, or connect to the APK's backend.
