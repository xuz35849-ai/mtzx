# MTzx V2.1 Android WebView collection design

## Scope
A user-operated Android WebView prototype. It is not a fake Meituan sign-in page and does not automate credentials. The user opens the official Meituan HTTPS page and signs in directly, if supported.

## Collection contract
1. User navigates to a supermarket or convenience-store product list.
2. User explicitly taps scan.
3. Injected script reads visible DOM containers containing both a currency marker and a visible sales label.
4. Script scrolls in bounded increments, emits screen events, and stops after 20 screens or two stable page-height checks.
5. Exact repeated candidate text is deduplicated within the scan.
6. Raw text is evidence, not a verified SKU record; human review is required before import.

## Data rules
Store name/address, product name, specification, list price, promotional price, displayed monthly sales, displayed cumulative sales, category, source URL, collection time, and screen index remain separate fields. Do not infer missing values. Keep monthly-sales and cumulative-sales labels distinct. Never calculate actual revenue from displayed monthly sales multiplied by price.

## Safety
HTTPS Meituan hosts only; no credential/cookie extraction; no CAPTCHA, login, access-control, anti-bot, rate-limit, or payment bypass. Scanning is user-triggered and bounded. If Meituan blocks WebView or automation, stop and use permitted official exports or manual capture.

## Alpha limitations
The generic DOM heuristic is not production-grade and may return zero candidates or duplicate nested containers. The Android source scaffold has not yet been compiled or tested on a physical device. CSV/JSON export and Python backend integration remain future tasks.
