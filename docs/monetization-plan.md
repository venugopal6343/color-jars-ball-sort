# Color Jars – hints, purchases and ads plan (v1.3, versionCode 8)

## Goals
1. Keep the game free and fair: every level can be finished without paying.
2. Earn from the few players who want help or hate ads, without annoying everyone else.
3. Keep the shop tiny and clear: a long list of choices makes people buy nothing.

## Hints
| Rule | Why |
|---|---|
| 5 free hints per player, for life | Players learn what a hint is worth before they are asked to pay |
| A hint shows one correct next move (glowing source jar, arrow on the target) | Players still play the level, the hint just unsticks them |
| A hint is used only when a move is actually shown | Never charge for "no move found" or a dead end (the game suggests Undo instead) |
| Tapping Hint again while a hint is showing is free | No accidental double charge |
| Counter on the home screen and in the level, always in sync: cyan "Hints: N", grey "Hints: 0" | The owner's request; grey at 0 tells the player why the shop opens |
| At 0, Hint opens the shop ("Out of hints!") and the level timer waits | Buying never costs the player the level |
| Free +1 hint by watching a video, up to 3 a day | Players who never pay still get help, and every video earns ad money |

## Products (Google Play in-app products)
Create these in Play Console → Monetize → In-app products. The IDs must match exactly.

| Product ID | What the player gets | Price (India) | Per hint | Shop label | Type |
|---|---|---|---|---|---|
| `hints_5` | 5 hints | ₹19 | ₹3.80 | – | consumable |
| `hints_15` | 15 hints | ₹49 | ₹3.27 | POPULAR | consumable |
| `hints_40` | 40 hints | ₹99 | ₹2.48 | BEST VALUE | consumable |
| `remove_ads` | No banner, no full-screen ads, forever | ₹149 | – | – | one-time |
| `noads_hints_40` | Remove Ads + 40 hints | ₹199 | – | BEST DEAL | one-time |

Why these numbers:
- **Three packs, not five.** 5/10/15/20/50 would make players stop and compare. Small, middle and big is the proven layout.
- **₹19 entry price.** It is an impulse buy, close to the lowest price Google Play allows in India. The first purchase is the hardest one, so it must be cheap.
- **The middle pack is "POPULAR".** Most people pick the labelled middle option. It is only ₹30 more than the small pack for 3× the hints.
- **The big pack is clearly cheaper per hint** (₹2.48 vs ₹3.80), for players who use hints a lot.
- **Remove Ads at ₹149.** This is the normal range for casual puzzle games in India. It is a one-time payment, kept forever and restored on a new phone.
- **The bundle (₹199)** costs ₹49 more than Remove Ads alone but adds 40 hints worth ₹99. It is the obvious best deal for anyone already paying to remove ads.
- **Other countries:** set the INR prices in Play Console and let Google convert the rest. The game always shows the price Google Play sends, in the player's own currency.

## Ads after "Remove Ads"
- The banner and full-screen ads stop at once and stay off, even after a reinstall (Restore purchases, or the automatic check at start).
- Rewarded videos stay available but optional: the free hint and the extra-time video. Players choose to watch them, so they are not "ads" in the annoying sense.

## Purchase safety (how the code works)
- The item is given first, then the purchase is confirmed with Google (consume for packs, acknowledge for Remove Ads). If the app closes in between, it finishes the job on the next start.
- Each purchase token is used once only, so nothing is ever given twice.
- Pending payments (UPI waiting, cash at a shop) show a message, and the item arrives when Google confirms it.
- "Restore purchases" button in the shop, plus an automatic check at start and when the app comes back to the screen.
- Purchases are tied to the player's Google account and handled only by Google Play. The game never sees card or UPI details.

## What the owner must do in Play Console (selling is blocked until the merchant account is verified)
1. Finish the payments profile verification (BillDesk KYC).
2. Monetize → In-app products → create the 5 products above (same IDs, titles, prices). Activate them.
3. App content → Data safety: add "Purchase history" (collected, not shared, for app functionality).
4. Update the privacy policy page (sites.google.com/view/colorjars-privacy) with the purchases paragraph from the in-game Privacy screen.

Until step 2 is done, the shop shows "Soon" instead of prices and nothing can be bought. The game works normally either way.

## Numbers to watch after release (Play Console → Monetize, AdMob)
- How many buyers out of daily players (casual puzzles: about 1–3%).
- Which pack sells most. If almost nobody buys `hints_40`, try ₹89.
- Remove Ads sales vs AdMob income per player. If Remove Ads sells well, keep ₹149; if it rarely sells, try ₹99 for a festival sale.
- Free video hints watched per day. A high number means hints are valued: good sign for pack sales.
