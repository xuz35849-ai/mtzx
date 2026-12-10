# MTZX Android single-store diagnostic test (V2.2 alpha)

This is a diagnostic build, not the final automatic category crawler.

## How to test
1. Install the debug APK from the GitHub Actions artifact.
2. Open MTZX and use its embedded official Meituan HTTPS page.
3. Sign in directly on the official Meituan page inside MTZX if needed. The Android WebView does not inherit Chrome's login session.
4. Manually navigate to one supermarket/convenience store.
5. Tap **锁定当前店铺并启动诊断**.
6. The scanner waits until the page has been stable for 4 seconds, then inspects visible product-card text and reports candidate categories, candidate page-global data object names/types, and sanitized resource paths.
7. Manually navigate within the same store to another category. The scanner waits for another 4-second stable period and scans the visible page.
8. If the detected store identity changes, scanning stops.

## Scope and safety
- Only the store manually opened and explicitly locked by the user is in scope.
- No store-list ranking or automatic navigation to another store.
- Products with a clearly displayed sales value of zero are excluded. Missing/unreadable sales are not treated as zero.
- This diagnostic build does **not** automatically click category tabs yet. It first verifies page structure and field extraction.
- It reads visible page text and page structure metadata inside the embedded WebView. It does not read, export, or transmit passwords, SMS codes, cookies, payment details, or request bodies.
- Resource diagnostics contain origin + path only; query strings are removed.
- The lowest visible price is recorded as a candidate price only; it is not yet verified as original price or lowest non-promotional price.
- Sales-based revenue is an estimate only when the displayed sales metric is a comparable quantity. It is not platform settlement data.
- The scanner is heuristic and has not been verified against a live authenticated Meituan store. A successful build is not proof of successful collection.

## Build
The GitHub Actions workflow builds a debug APK. Download the mtzx-capture-debug-apk artifact from the successful workflow run. No APK should be described as ready until the workflow succeeds.

## Privacy
The user signs in directly on the official Meituan page inside the app. MTZX must not request or store account passwords, verification codes, cookies, or payment details. Captured page data should be reviewed before sharing.
