# Payments setup (Stripe)

The `/pay` page and `/api/pay/*` routes stay in "almost ready" mode until `STRIPE_SECRET_KEY` is set.
Amounts live in `src/data/config.ts` (`payments`). The Worker charges from that file, never from the browser.

## 1. Test mode first (PowerShell, repo root)
```powershell
cd "C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site"
npx wrangler secret put STRIPE_SECRET_KEY      # paste sk_test_...
npm run deploy
```
Visit https://dedevanddesign.com/pay, pay a deposit with card 4242 4242 4242 4242.

## 2. Webhook (payments land in Nexus CRM)
Stripe Dashboard > Developers > Webhooks > Add endpoint
- URL: `https://dedevanddesign.com/api/stripe/webhook`
- Events: `checkout.session.completed`, `invoice.paid`
```powershell
npx wrangler secret put STRIPE_WEBHOOK_SECRET  # paste whsec_...
```

## 3. Full builds: Stripe Invoices
Create the invoice in Stripe (Dashboard or Claude via the Stripe connector). Stripe emails the client a pay link.
Clients can also pay at `/pay` with the invoice number + their email (`/pay?invoice=NUMBER` pre-fills it).

## 4. Go live
Swap `STRIPE_SECRET_KEY` to `sk_live_...` and add a live-mode webhook with its own `whsec_`. Confirm the deposit and
care-plan amounts in `config.ts` first.

## Optional: label payments correctly in Nexus
`dedd_ingest_lead` titles every activity "Saved a website design" unless the type is known. Payments arrive with
`type = 'payment'`; apply `nexus-payment-subject.sql` to give them their own subject. Not applied automatically.
