# Modyrn Pulse to-do

## Scores
- [ ] Sign up at dashboard.api-sports.io (free) and add the key to the Worker as Secret APISPORTS_KEY
- [ ] Confirm with API-SPORTS that the free plan allows use on a commercial site (or upgrade)
- [ ] After adding the key, check each league tab on the live site

## Before promoting the site
- [ ] Add a contact email (data/site.json → contactEmail)
- [ ] Privacy Policy covering creator applications, early-access emails and approximate location for weather (content/legal/privacy.html)
- [ ] Terms of Service and DMCA pages (copy from modyrnpulse.pages.dev, then update for creators)
- [ ] Optional: delete the old Pages project and the unused modyrnpulse-signups database in Cloudflare
- [ ] Optional: remove the SQUARE_ACCESS_TOKEN secret from the Worker if you added one

## Payments (see the whiteboard plan)
- [ ] Contact Finix sales: marketplace setup, creator identity checks, tax forms, sandbox account
- [ ] Payments lawyer review of the money flow
- [ ] Decide the platform fee

## Next builds
- [ ] Mockups: creator sign-up flow and earnings dashboard
- [ ] Creator accounts, profiles and posting
- [ ] Media hosting for video and audio (decide: Cloudflare Stream/R2 or embeds)
- [ ] Subscriptions and tips through Finix (PayPal optional), once approved
