# Color Jars vc9 (1.3.0) — release-day checklist

Ready now (2026-12-20):
- `ColorJars-v1.3.0.aab` = versionCode 9, 500 levels, 1 video hint a day, Lifetime Remove Ads, TAKE/DROP hint arrow
  that never covers another jar. Bundle check passed (target 36, signed, not debuggable, no test files, test switch OFF).
- Full robot QA passed: all 500 levels played to a win, layout at 320×568 / 375×812 / 412×915 / 768×1024 / 1280×800,
  hints (arrow position checked on every hint move), shop, ads, consent, Android bridge, monkey.
- Store text: `store/LISTING-v1.3.0.md`. Screenshots: `store/screenshots-v8/1-5`. Video: https://www.youtube.com/watch?v=ujKB8lMul7w
- Privacy policy source with a Purchases section: `store/privacy-policy.html` (dated 20 Dec 2026).

Gate: BillDesk / Play payments profile shows no "Issue with account" and products can be bought.

On the day (in this order):
1. Upload vc9 to **Internal testing** (replaces vc8 there) → install from the Play internal link on the owner's phone.
2. Add the owner's Gmail as a **licence tester** (Play Console → Settings → License testing) → buy each product once
   on the phone with the test card (no real money): hints_5, remove_ads, noads_hints_40; check Restore purchases
   after uninstall + reinstall.
3. Read the **pre-launch report** for vc9 (crashes must be 0).
4. Google Site privacy policy: paste the Purchases section + updated lines from `store/privacy-policy.html`, publish,
   check signed out.
5. Data safety: re-read Google's in-form help for "Purchase history". The app sends no purchase data to the developer
   (no server); Google Play billing handles it. Update only if the form's guidance requires it.
6. Store listing: short + full description, 5 new screenshots, video URL (from LISTING-v1.3.0.md).
7. **Production**: promote the same vc9 from internal (no rebuild), release notes below, full rollout.
   Send all changes for review together.
8. When live: commit + tag `v1.3.0-production` + push to GitHub.

Release notes (en-US, under 500 chars):
500 levels in 20 worlds, now much tougher from level 50 on.
New hints: a big arrow shows which jar to take from and where to drop.
5 free hints to start, 1 more free each day for a short video, or get more in the shop.
Remove Ads: one payment, ad-free for life on your Google account.
