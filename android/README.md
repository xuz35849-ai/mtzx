# MTzx Android WebView capture prototype (V2.1 alpha)

This source scaffold opens the official Meituan HTTPS site in an Android WebView. The user logs in directly on that official page. It does not provide a lookalike login form, collect passwords, read cookies, or submit orders/payments.

## Current behavior
- Restricts navigation to HTTPS hosts under `meituan.com`.
- Opens the public Meituan H5 entry by default; user can enter another official Meituan HTTPS URL.
- Injects `assets/mtzx_capture.js` after page load.
- Starts a user-triggered bounded scan (maximum 20 screens), looking for visible DOM text containing both a currency marker and a displayed sales label (`月售`, `已售`, or `销量`).
- Deduplicates identical candidate text within one scan and reports per-screen counts.

## Limitations
This is an alpha prototype, not a verified Meituan adapter. Meituan may block WebView, use a different official authentication host, render cards in ways the generic heuristic cannot recognize, or prohibit automated access. If blocked, stop; do not bypass verification, anti-bot controls, or access restrictions. The scanner only emits raw visible-text candidates; it does not guarantee correct product/SKU/price/sales extraction, does not export CSV/JSON, and is not yet connected to the Python analysis pipeline. Human review is required. Missing fields remain blank. Monthly-sales labels are not actual order-line quantities; do not estimate revenue as price multiplied by monthly sales.

## Build
Open `android/` in Android Studio, or build with Gradle 8.9+ and Android Gradle Plugin 8.7.3. No Gradle wrapper is included yet. A repository commit does not install an APK on the user's phone.

## Privacy
Do not send passwords, SMS codes, cookies, or payment details to MTzx. The user authenticates on the official Meituan page. Review and minimize captured page text before sharing.
