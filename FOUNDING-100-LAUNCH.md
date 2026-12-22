# Founding 100 campaign — launch handoff

## Release gate

- This branch is a marketing-site implementation, not a verified production publication. The live www site is currently different from this repository and the Figma Make editor returned a WebGL-unavailable error.
- Do not merge over or duplicate the separate demo PR #64. Rebase the campaign changes once that work is ready. Campaign banner does not change existing homepage demo/signup buttons. Public Acme demo URL verified separately: https://sst-acme-interactive-demo.pages.dev/demo/#command-centre (synthetic sample data). It currently contains ordinary free-trial CTAs, so visitors should return to the Founding 100 page to enroll.
- Confirm the $349 invoice/payment link and actual paid workspace provisioning with the owner; never reuse the $2,499 or $3,499 checkout paths. The initial request page opens the already-published founder email/WhatsApp. It does not submit an application, reserve a spot, process payment or provision access automatically.
- Track a unique paid company/workspace ledger (payment reference, activation status, paid through date, year-two rate and consented contact details). Only settled, eligible paid workspaces count. At 100, close intake and remove the offer from banners, sitemap/llms offer copy and any ads. Do not show an unverified remaining-spots number. Confirm refunds, taxes, renewal and onboarding terms before collecting payment.
- Verify final live homepage/pricing campaign links, route, mobile breakpoints, keyboard navigation, CTA destinations, actual payment/entitlement ($349 USD / 12 months / Growth), renewal terms and event endpoint. No customer payment or production records during preview. Use existing privacy controls and no new tracker.

## Figma Make integration brief

Use existing SaaS Value Website components/typography/green-beige palette. Preserve the interactive-demo work: Interactive Demo as primary homepage CTA, Create my workspace secondary, key modules in the sample workspace; no Check a Deadline CTA. Add a static, non-sticky announcement above the main hero and a clean pricing-page campaign panel linking to /founding-100. Do NOT rewrite unrelated pages or alter demo hosting. Implement /founding-100 as a responsive dedicated route with page title, description, canonical, social share tags, accessible accordion and FAQ structured data matching displayed copy. Use existing product screenshot or the verified public Acme demo; no fictional testimonials, badges or scarcity counters. Reproduce the exact approved price schedule: $349 USD first 12 months paid upfront; $2,499 USD year two if renewed; prevailing regular rate year three onward; capped at 100 paying companies, 250 active contracts and unlimited users, existing Growth cloud features only. No trial or downgrade for the cohort. Primary CTA “Request to join” opens founder-assisted email; secondary “Explore interactive demo” links to verified Acme demo. Do not link to standard paid checkout or imply instant activation. Copy, visual structure and CSS are in founding-100/index.html and founding-100/founding.css. Preserve existing regular plans unless owner separately authorizes a wider change. Publish only after demo release and actual paid enrollment readiness are verified.

## Acquisition and organic distribution

Canonical campaign URL (once published): https://www.saasspendtrack.com/founding-100/
- LinkedIn launch: ?utm_source=linkedin&utm_medium=organic_social&utm_campaign=founding100&utm_content=launch
- YouTube long form: ?utm_source=youtube&utm_medium=organic_video&utm_campaign=founding100&utm_content=longform
- YouTube Shorts: ?utm_source=youtube&utm_medium=organic_video&utm_campaign=founding100&utm_content=short01
- Instagram Reels/bio: ?utm_source=instagram&utm_medium=organic_social&utm_campaign=founding100&utm_content=reel01
- Warm introductions: ?utm_source=founder_network&utm_medium=referral&utm_campaign=founding100
Submit the live canonical page to Search Console and Bing Webmaster Tools after publication. Verify robots, HTTPS canonical, sitemap, internal links, FAQ content, and render. Don't claim search inclusion or AI citations before evidence. Record campaign page views, offer clicks, join clicks, email/WhatsApp intent and demo clicks using the existing event endpoint. These are not conversions; reconcile settled invoices and activated workspaces separately. No new cookie.
Post one launch video, two cut-downs, pinned LinkedIn founder post, one guide per week about missed renewal / SaaS inventory / budgeting, and source-tagged links. Cross-promote via company profile and existing newsletter/communities where permitted. Personalize warm introductions to finance leaders, RevOps peers and fractional CFOs; do not spam.

## Founder video: 45–60 seconds

Camera: eye-level, clean background, direct to lens, no intro music before hook. Capture vertical 9:16 and horizontal clean take. B-roll: genuine sample workspace; no real customer contracts.
Script:
“I’m opening our $3,499-a-year SaaS spend management platform to the first 100 companies for $349. Not a seven-day trial. A full year of paid access. SaaS contracts often renew before finance teams realize when notice is due. SaaS Spend Track puts your contracts, renewals, costs and owners into one workspace. I want our next version to be built with the people doing this work every day. You get the working Growth cloud platform and a direct feedback channel with me. In year two, if you renew, it’s $2,499; regular pricing applies from year three. If you manage software spend and want to shape what we build, visit SaaS Spend Track and request a Founding 100 spot. Only confirmed paying companies count toward the 100.”
On-screen: “$349 / first 12 months”, “$2,499 / year 2”, “Regular rate from year 3”, “100 companies”. Use only genuine product footage. End with the campaign URL once verified public.

## YouTube long-form: 4–6 minutes
Title: Why I'm offering our $3,499 SaaS spend management platform for $349
Thumbnail text: $3,499 → $349 | FIRST 100
0:00–0:25 hook: “What if one software renewal you missed cost more than the annual tool that could help you track it? I’m launching a design partnership: our $3,499 Growth cloud product for $349 for the first 12 months.”
0:25–1:15 problem: real workflow, vendor owner, renewal date versus cancellation notice. Use generic example, not an invented customer outcome.
1:15–3:15 show actual product: sample dashboard, contracts, renewal center, spend reports. Explain what each screen helps decide; distinguish current product from synthetic demo.
3:15–4:15 founder case: “We need feedback from actual finance and procurement teams rather than a long feature wish list. I’m choosing learning and trust over maximizing first-year subscription revenue.”
4:15–5:00 pricing and scope: 100 companies, annual $349 up front, $2,499 year two if renewed, prevailing regular plan year three, 250 contracts/unlimited users, cloud plan. Explain manual confirmation and onboarding.
5:00–5:30 CTA: request a spot at verified campaign link, or explore the sample demo. No fake urgency or guaranteed savings.
Description: first two lines give pricing and campaign link with longform UTM; add chapters, product demo/trust links, no misleading hashtags.
Clips: (1) “Why I'm cutting the price by 90%” hook + offer; (2) “The renewal date isn't your real deadline” contract example + sample screen; (3) “Do you really know what your SaaS costs?” sample spend report + CTA.
