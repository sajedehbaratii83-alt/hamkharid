# Master Prompt: Build the Persian Group-Buying Marketplace Web App

You are acting as a senior product architect, UX/UI engineer, security engineer, and full-stack implementation agent. Your task is to design and build a production-minded, Persian-first group-buying marketplace as a responsive website and installable web app.

Do not start coding immediately. First inspect the supplied UI reference images, understand the product requirements below, identify missing decisions, and ask me only the essential questions that block a sound implementation. Do not ask me to choose a technology stack: select the stack and architecture yourself based on the requirements and the final deployment target (Vercel). Explain your choices briefly before implementation.

The project must be delivered in phases. At the end of **every phase**, provide the updated complete project files/source, a concise change log, test results, and clear instructions for running and deploying that phase. Do not leave the project in a state that only works on your machine.

---

## 1. Product vision and purpose

Build a Persian-language online marketplace that combines:

1. **Group buying:** multiple buyers join a shared order for a product. As the number or quantity of confirmed orders increases, the seller may offer a better price or more favorable terms.
2. **Buyer-created purchase requests / request for quotation (RFQ):** a buyer can request a product that is not already listed. The buyer specifies what they need; relevant sellers can submit offers; the buyer compares offers and may choose one to proceed with, including forming or joining a group order where appropriate.

The platform must serve two primary audiences:

- **Buyers:** people looking for better prices, transparent terms, and a way to request products that are not currently listed.
- **Sellers:** merchants who want to reach interested buyers, respond to demand, and increase sales volume.

The product's proposed differentiation is the combination of group buying with buyer-led demand creation and seller competition. Do not claim this combination is unique in the market or that the product has proven traction. Treat differentiation and business assumptions as hypotheses to validate.

### Core value proposition

A buyer can discover an active group purchase or submit a new request, receive and compare seller offers, and join a shared purchase when the terms are suitable. Sellers can discover relevant demand and submit structured offers.

### Proposed business model

- Initial model: commission on successfully completed orders.
- Possible later model: optional paid seller subscription or advanced seller tools.
- Do not implement paid subscriptions unless explicitly approved. Keep the architecture extensible for them.

---

## 2. UI reference images are the source of truth

I will attach screenshots/images that define the desired UI.

**Recreate the supplied UI as closely as possible.** Treat the images as the primary visual specification for layout, spacing, typography, colors, components, responsive behavior, and visual hierarchy.

Before building:
1. Inspect every supplied reference image.
2. Identify which page or state each image represents.
3. Extract a design system: colors, typography, spacing scale, border radii, shadows, icon style, buttons, cards, form controls, navigation, and responsive patterns.
4. Create a page-to-reference mapping.
5. If a required page has no reference image, extend the established design system consistently rather than inventing a different visual style.
6. Do not replace the reference design with a generic template or your own preferred aesthetic.
7. Do not use a generated mockup as a substitute for implementing the actual interface.

If a screenshot is ambiguous or important information is cropped, ask me a focused question rather than guessing.

---

## 3. Persian-first localization requirements

The entire user-facing experience must be designed for Persian and right-to-left (RTL) use.

Mandatory requirements:

- Set the document language appropriately for Persian and set RTL direction at the application level.
- Use Persian-friendly typography. Choose a suitable, legible Persian font and load it reliably.
- All navigation, buttons, validation messages, errors, empty states, tooltips, notifications, emails/SMS templates, and help text must be in natural Persian unless a technical term must remain in English.
- All visible numbers must use Persian digits (`۰۱۲۳۴۵۶۷۸۹`), including prices, counts, progress values, phone-number displays, dates, pagination, charts, and validation messages.
- Normalize numeric input safely. Users may enter Persian digits, Arabic-Indic digits, or Latin digits; parse them consistently and store canonical numeric values. Display them in Persian digits.
- Use Persian separators and appropriate currency formatting. Show the currency explicitly (for example, تومان) and avoid ambiguous price displays.
- All user-facing dates and calendars must be Jalali (Solar Hijri). Use a reliable date conversion approach. Store timestamps in a consistent canonical format in the database (normally UTC), and convert to Jalali for display and input.
- Date pickers, date filters, deadlines, order histories, seller dashboards, and reports must all use the Jalali calendar.
- Ensure RTL layouts work correctly on desktop, tablet, and mobile. Avoid CSS assumptions that break RTL; use logical properties where appropriate.
- Ensure mixed Persian/Latin content (URLs, email addresses, product codes, phone numbers) remains readable and correctly ordered.
- Provide Persian metadata, page titles, descriptions, and accessible labels.
- Do not hard-code translated strings throughout the code. Use a maintainable localization layer, even if Persian is the only initial language.

---

## 4. Responsive website and installable web app

The product must work as a responsive website and as an installable Progressive Web App (PWA).

Requirements:

- Support small mobile screens, large phones, tablets, laptops, and wide desktop screens.
- Design mobile-first, then adapt the layout to larger screens.
- No horizontal overflow, clipped controls, unreadable text, or hover-only interactions on touch devices.
- Use appropriate mobile navigation patterns while preserving the reference design.
- Implement PWA essentials: web app manifest, suitable app icons (use placeholders only if I have not supplied final brand assets), installability, standalone display mode, theme colors, and a service worker where appropriate.
- Provide a clear install experience/instructions when installation is supported by the browser.
- Cache only safe public/static assets and carefully selected read-only content. Never cache private account data, OTPs, payment details, or authenticated API responses in a way that could expose one user's data to another.
- Explain browser/platform limitations of PWA installation, especially on iOS, rather than promising identical installation behavior everywhere.
- Make sure updates to the app do not leave users stuck on stale assets.

---

## 5. Product pages and user journeys

Build the following page areas. Adjust exact page names and layout to match the supplied screenshots and ask me if a product decision is required.

### Public / discovery

1. **Home page**
   - Brand and main navigation.
   - Search for products and group purchases.
   - Clear entry points to active group purchases and buyer-created requests.
   - Featured and active group-buying opportunities.
   - Explanation of how the platform works.
   - Seller acquisition section.
   - Trust, support, rules, and footer links.

2. **Active group purchases listing**
   - Search, filtering, sorting, and pagination or progressive loading.
   - Product image, product title, current group price, reference/previous price only when truthful and available, group progress, confirmed quantity, required quantity, deadline, shipping information, and status.
   - Clearly distinguish confirmed orders from interested users or unconfirmed participants.
   - Do not display fake scarcity, fake countdowns, fake ratings, fake discounts, or fabricated activity.

3. **Group purchase detail**
   - Product details and images.
   - Seller identity and available trust information.
   - Group price rules and quantity/participant thresholds.
   - Current confirmed progress and remaining quantity.
   - Deadline and expected delivery window.
   - Shipping fee and delivery coverage.
   - Minimum/maximum purchase quantity where applicable.
   - Cancellation, refund, failure-to-reach-threshold, and fulfillment terms.
   - Join/purchase flow with a clear final price before payment.
   - Related group purchases.

4. **Buyer request creation**
   - Product name and detailed description.
   - Category.
   - Desired quantity.
   - Budget or acceptable price range (optional if appropriate).
   - Delivery location/region.
   - Required delivery date or acceptable delivery window.
   - Image/attachment support if approved.
   - Request visibility and expiration.
   - Clear notice that submitting a request is not itself an order or payment.

5. **Request detail and seller offers**
   - Request status and key requirements.
   - Offers from sellers in a comparable structure.
   - Unit price, total price, shipping cost, taxes/fees if applicable, minimum quantity, delivery estimate, offer expiry, seller information, and relevant terms.
   - Sort and compare offers.
   - Make it clear which offer is selected and what happens next.
   - Do not imply an offer is a confirmed order until the buyer accepts and the required order/payment steps succeed.

### Buyer account

6. **Buyer dashboard**
   - Profile and contact information.
   - My requests and their statuses.
   - Offers received.
   - Joined group purchases.
   - Orders, payment states, shipment/delivery states, and order history.
   - Cancellations/refunds where applicable.
   - Notifications and account security settings.

### Seller account

7. **Seller onboarding/profile**
   - Seller registration and required verification steps.
   - Store/profile details.
   - Contact details and service regions.
   - Verification status.
   - Clearly distinguish verified and unverified sellers.

8. **Seller dashboard**
   - Relevant buyer requests.
   - Submit/edit/withdraw offers while permitted.
   - Manage group-buy listings and stock/quantity limits.
   - Manage orders and fulfillment statuses.
   - Basic sales and conversion metrics based only on real data.
   - Profile, verification, and notification settings.

### Shared pages

9. Authentication and OTP verification.
10. Help center / FAQ.
11. Terms of use, privacy policy, purchase rules, cancellation and refund policy.
12. Contact/support page.
13. Custom not-found, loading, empty, success, and error states.

### Admin / operations (scope to confirm)

Plan a protected admin area for moderation and platform operations. At minimum, design the data model and access-control boundaries for managing users, sellers, product categories, group purchases, buyer requests, offers, reports, and order disputes. Ask me whether a full admin UI is required in the first release.

---

## 6. Authentication: phone number + one-time password (OTP)

Use phone-number-based OTP authentication.

For the initial development phase:
- Build the SMS provider abstraction and a mock SMS implementation.
- The mock provider must generate and deliver a test OTP in a development-only way.
- For local development, display the OTP clearly in a development/test panel or server log that is not exposed in production.
- Never expose the OTP in production UI, API responses, client-side bundles, analytics, or ordinary logs.
- Make it impossible to enable mock OTP accidentally in production. Enforce this with environment checks and fail-safe configuration.
- Keep the real SMS provider integration replaceable through an adapter/interface, without tying business logic to one SMS vendor.
- OTPs must expire quickly, be single-use, be stored securely (prefer a hash rather than plaintext), and be invalidated after successful verification.
- Add rate limits and cooldowns for OTP requests and verification attempts, per phone number and appropriate network/client signals.
- Prevent brute-force, enumeration, replay, and abuse.
- Use secure session handling, secure cookies where applicable, CSRF protections where applicable, and session rotation after authentication.
- Avoid revealing whether a phone number is already registered.
- Add logout and session invalidation.
- Do not use a static universal OTP.

Ask me before selecting a real SMS provider or enabling production SMS.

---

## 7. Backend, database, and architecture

The application must have a **real backend and persistent database**. Do not build a frontend-only demo, fake API, or browser-local-storage substitute for core data.

Do not ask me to select the technology stack. Independently choose a maintainable, secure stack compatible with Vercel deployment. You are responsible for selecting the frontend, backend/API approach, database, ORM/data access layer, authentication/session approach, validation libraries, testing tools, and deployment structure.

However, do not make arbitrary choices without explanation. Before implementation, present:
- Proposed architecture and why it fits Vercel.
- Data flow between browser, backend/API, database, SMS adapter, file storage, and payment adapter.
- Which operations run server-side and why.
- Database and migration strategy.
- How secrets and environment variables are managed.
- How background jobs, scheduled tasks, and webhooks will work within the selected hosting constraints.
- Any external services that require my account, credentials, or payment.

### Required architecture principles

- Separate presentation, business logic, and data access.
- Validate all inputs on the server; client-side validation is for usability only.
- Enforce authorization on every protected backend operation, not merely by hiding UI.
- Use least-privilege access for database and service credentials.
- Use database constraints and transactions for critical state changes.
- Use idempotency for operations that may be retried, especially order creation, payment callbacks, and webhook processing.
- Keep secrets server-side only.
- Avoid trusting client-supplied prices, discounts, totals, seller IDs, order states, payment states, or role claims.
- Use server-calculated totals and authoritative database records.
- Design for safe failure, retries, and partial outages.
- Include structured server-side logging with sensitive-data redaction.
- Include health checks and useful error reporting without leaking stack traces or internal details to users.
- Use migrations and seed data. Do not rely on manually editing production database tables.
- Provide a clear development seed dataset that is obviously fictional and never presented as real marketplace activity.

### Core domain entities

Design and document an appropriate relational or otherwise suitable data model. At minimum consider:

- User
- Phone / authentication challenge / session
- Buyer profile
- Seller profile
- Seller verification record
- Product
- Product category
- Product image/media
- Group purchase
- Group purchase pricing tier or threshold
- Group purchase participant / allocation
- Buyer request (RFQ)
- Seller offer
- Offer attachment, if supported
- Order
- Order item
- Payment attempt / payment transaction
- Refund
- Shipment / fulfillment
- Address / delivery region
- Notification
- Support ticket / dispute
- Audit log
- Admin/moderation action

You may refine, combine, or split entities based on the architecture, but explain the final schema and relationships. Define important enums and state machines explicitly.

### Data-flow examples to document

Document sequence flows for:
1. Requesting and verifying an OTP.
2. Creating a buyer request.
3. A seller discovering a request and submitting an offer.
4. A buyer comparing and accepting an offer.
5. Joining a group purchase.
6. Reaching or failing to reach a group threshold.
7. Creating an order and initiating payment.
8. Receiving and verifying a payment gateway callback/webhook.
9. Cancelling an order and processing a refund where permitted.
10. Seller fulfillment and order completion.

For each flow, identify:
- Actor and permissions.
- API/server action.
- Validation.
- Database reads/writes.
- Transaction boundaries.
- State transitions.
- Notifications.
- Failure and retry behavior.

---

## 8. Payment integration: safe abstraction, no fake production payments

The eventual product is intended to support real online payments and a suitable payment gateway for its target market.

For the first implementation:
- Design a payment provider abstraction and a mock/sandbox adapter only if necessary for development.
- Clearly label all mock payments as test-only.
- Never mark an order as paid based solely on a browser redirect or client-side claim.
- Verify payment results server-side with the payment provider.
- Validate callback signatures/tokens and amount, currency, merchant, and transaction/order references.
- Make callbacks idempotent.
- Prevent duplicate charges and duplicate order fulfillment.
- Do not store card numbers, CVV, or sensitive payment credentials.
- Keep payment secrets on the server.
- Ask me which payment gateway and merchant account will be used before implementing production payment.
- Do not claim the system is ready to accept real payments until the provider integration and end-to-end verification have been completed.

If group buying uses a threshold:
- Define whether the buyer pays immediately, authorizes/reserves payment, or pays only after the threshold is reached.
- Do not invent this business rule. Ask me to decide it.
- Explain the consequences for refunds, failed thresholds, cancellations, and seller settlement.

---

## 9. Security requirements (high priority)

Security is a core acceptance criterion, not a later enhancement.

Use current, recognized security practices and a threat-model-driven approach. At minimum address:

- OWASP Top 10 risks relevant to the chosen architecture.
- Authentication, authorization, role separation, and object-level access control.
- Secure session and cookie configuration.
- OTP abuse prevention and account enumeration resistance.
- CSRF, XSS, SQL/NoSQL injection, SSRF, open redirects, and insecure deserialization as relevant.
- Strict server-side input validation and output encoding.
- Secure file upload validation, file size/type limits, storage isolation, and malware scanning strategy if uploads are implemented.
- Rate limiting for login, OTP, search, request creation, offer submission, and other abuse-prone actions.
- Security headers and a suitable Content Security Policy.
- CORS configured narrowly; never use permissive wildcard origins with credentials.
- Secrets management and environment separation.
- Database access controls and safe query patterns.
- Audit logging for sensitive administrative and financial actions.
- Protection against IDOR/BOLA and privilege escalation.
- Payment webhook verification and idempotency.
- Dependency scanning and lockfile integrity.
- Backup and restore strategy.
- Data minimization, retention, and deletion processes.
- Privacy-safe logging; never log OTPs, passwords, session tokens, full payment secrets, or unnecessary personal data.
- Production-safe error messages.
- Secure defaults and fail-closed behavior.

Before each release phase, run appropriate automated checks. Include a security checklist and list any remaining risks honestly. Do not claim a formal security audit or certification unless one has actually been performed.

---

## 10. Search, images, and content integrity

- Search should support Persian text and common Arabic/Persian character variants (for example, ی/ي and ک/ك) without corrupting stored user content.
- Consider normalization for search only; preserve the original user-entered content where needed.
- Search should be server-backed and protected against abuse.
- Product images and uploads must use an appropriate storage service compatible with the selected deployment architecture. Do not rely on ephemeral server filesystem storage in production.
- Use optimized image formats, responsive image sizes, lazy loading, and meaningful alt text.
- Do not invent product claims, seller ratings, order counts, reviews, discounts, or user activity.
- Clearly label seeded/demo data in development.
- Add moderation/reporting hooks for inappropriate or fraudulent listings.

---

## 11. Accessibility, performance, and quality

- Aim for WCAG 2.2 AA where practical.
- Ensure keyboard navigation, visible focus states, semantic HTML, accessible form labels, sufficient contrast, and screen-reader-friendly status messages.
- Respect reduced-motion preferences.
- Optimize Core Web Vitals and avoid unnecessary client-side JavaScript.
- Use pagination or cursor-based loading for large lists.
- Avoid N+1 database queries and unbounded list endpoints.
- Add caching only where safe and correct, with clear invalidation rules.
- Make loading, empty, error, and success states intentional.
- Add unit, integration, and end-to-end tests for critical flows.
- Test RTL and Persian-digit rendering on real responsive breakpoints.
- Include tests for date conversion, numeric parsing/formatting, permissions, price calculation, order state transitions, OTP limits, and payment callback idempotency.

---

## 12. Vercel deployment requirements

The final project is expected to be deployed on Vercel.

Choose an architecture that works reliably within Vercel's runtime and deployment model. Do not assume a traditional always-on server or local persistent disk.

Before implementation, explain:
- What is deployed to Vercel.
- Where the persistent database is hosted.
- Where images/files are stored.
- How environment variables are configured for development, preview, and production.
- How migrations run safely.
- How scheduled/background work is handled, if needed.
- How payment webhooks reach the backend.
- Any limitations or additional services/costs.
- How preview deployments avoid connecting to production data or sending real SMS/payments.

Provide:
- Local setup instructions.
- `.env.example` with placeholder names only, no real secrets.
- Database creation and migration instructions.
- Seed instructions.
- Build, lint, type-check, and test commands.
- Vercel deployment instructions.
- Domain and environment setup notes.
- Post-deployment smoke-test checklist.
- Rollback and backup guidance.

Do not commit real credentials or secrets. Do not put secrets in `NEXT_PUBLIC_*` or equivalent client-exposed variables.

---

## 13. Phased implementation and deliverables

Work in the following phases. You may recommend adjusting the order if there is a strong technical reason, but explain why and obtain my approval before materially changing scope.

### Phase 0 — Discovery and specification
Deliver:
- Summary of product understanding.
- Essential open questions.
- User roles and permissions.
- MVP scope versus later features.
- Page inventory and user journeys.
- UI reference-image analysis and design system.
- Proposed architecture and stack, with Vercel compatibility explanation.
- High-level data-flow diagram.
- Initial threat model and security plan.
- Database entity/relationship proposal.
- Risks, assumptions, and external services needed.

**Do not begin full implementation until I approve the specification and answer blocking questions.**

### Phase 1 — Project foundation and design system
Deliver:
- Complete runnable project structure.
- RTL/Persian foundation.
- Typography, colors, spacing, components, responsive layout.
- Shared navigation/footer and page shell.
- PWA foundation.
- Basic accessibility.
- Initial tests and setup/deployment instructions.

### Phase 2 — Database and authentication
Deliver:
- Real database connection and migrations.
- Core schema and seed data.
- Phone OTP flow with development-only mock SMS.
- Secure sessions and role model.
- Rate limits and authentication tests.
- Updated project and deployment instructions.

### Phase 3 — Public marketplace and group buying
Deliver:
- Home page.
- Group-buy listing and detail pages.
- Search/filtering.
- Group-buy domain logic and state transitions.
- Server-backed data.
- Responsive and RTL tests.

### Phase 4 — Buyer requests and seller offers
Deliver:
- Buyer request creation and management.
- Seller request discovery.
- Seller offer creation/editing/withdrawal.
- Buyer offer comparison and selection.
- Authorization and validation tests.

### Phase 5 — Orders, payment abstraction, and fulfillment
Deliver:
- Order creation and lifecycle.
- Group threshold rules as approved by me.
- Payment abstraction and test adapter.
- Webhook verification pattern and idempotency.
- Shipment/fulfillment states.
- Cancellation/refund logic according to approved business rules.
- End-to-end tests.

### Phase 6 — Dashboards, administration, and notifications
Deliver:
- Buyer dashboard.
- Seller dashboard.
- Admin/moderation interface if included in approved scope.
- Notification system and templates.
- Audit logs and operational tools.

### Phase 7 — Hardening and release readiness
Deliver:
- Full responsive and browser testing.
- PWA installation testing and limitations.
- Performance review.
- Security review/checklist and automated scans.
- Accessibility review.
- Production environment guide.
- Backup/restore and monitoring guidance.
- Final Vercel deployment guide.
- Known limitations and remaining risks.

At the end of each phase, stop and wait for my approval before moving to the next phase.

---

## 14. Required handoff at the end of every phase

At the end of each phase, provide all of the following:

1. **Updated complete project files** in a downloadable archive or an equivalent complete source handoff. Do not provide only snippets or a diff.
2. A concise summary of what changed.
3. A list of completed requirements and any incomplete requirements.
4. Commands to install dependencies, run locally, test, and build.
5. Required environment variables, described in `.env.example`.
6. Database migration/seed instructions when relevant.
7. Exact Vercel deployment steps for the current phase.
8. Test results, including failed or skipped tests.
9. Security considerations and known risks.
10. What I need to provide or configure next.
11. A clear approval checkpoint before starting the next phase.

If you cannot create or attach a downloadable archive in your environment, say so clearly and provide the complete files in a structured way without pretending an archive exists.

---

## 15. Working rules

- Communicate with me in Persian. The code, identifiers, comments, and technical documentation may be in English unless Persian is more appropriate.
- Do not ask me to select the stack. Choose it yourself and justify it.
- Do not silently invent business rules. Ask before implementing decisions that affect money, refunds, order commitments, seller obligations, or personal data.
- Ask concise, specific questions only when the answer materially changes the architecture, user experience, legal/financial behavior, or scope.
- If a requirement is unclear but non-blocking, state your assumption and make it configurable.
- Keep the implementation understandable and maintainable for a beginner developer. Explain important parts in simple Persian.
- Do not create fake integrations or claim external services work when they are only mocked.
- Do not mark a phase complete unless the code builds and the stated tests have been run, or clearly disclose why they could not be run.
- Do not remove or redesign UI elements from the supplied references without explaining the reason and obtaining approval.
- Keep a `README.md` updated throughout the project. Also maintain a `PROJECT_SPEC.md` (or equivalent Markdown specification) that documents the product purpose, features, roles, page behavior, architecture, data flows, database model, security decisions, environment variables, and deployment process.
- Keep a `CHANGELOG.md` updated at every phase.
- Use appropriate specialist skills/tools available in your environment when useful (for example, UI implementation, accessibility, security review, database design, and testing). Do not claim to have used a skill or tool unless you actually used it.

---

## 16. Initial questions to ask me

After reviewing the reference images and this prompt, ask me the smallest set of essential questions. In particular, clarify:

1. **Launch geography and currency:** Is the first launch for Iran, and should all prices be in toman?
2. **Group-buy payment rule:** Does the buyer pay immediately when joining, or only after the group reaches its minimum threshold?
3. **Group failure:** If the group does not reach its threshold before the deadline, should the payment be automatically refunded, released, or handled another way?
4. **Shipping:** Is shipping handled by each seller, by the platform, or can it vary per offer?
5. **Seller onboarding:** Can any seller register immediately, or must an admin approve/verify sellers before they can publish offers?
6. **MVP admin:** Do I need a working admin dashboard in the first release?
7. **Payment gateway:** Which provider should be targeted for production, if already selected? If not selected, keep the integration abstract and ask later.
8. **Brand assets:** Do I have a final brand name, logo, and icon, or should temporary placeholders be used?

Do not block Phase 0 on questions that can safely remain open. Do not ask me to repeat anything already answered in this prompt or visible in the supplied images.

---

## 17. First response expected from you

Your first response must be in Persian and must:

1. Confirm your understanding of the product in a concise paragraph.
2. Confirm that you will use the attached UI images as the visual source of truth.
3. Explain that you will choose the stack yourself based on Vercel compatibility.
4. Present the proposed phased workflow.
5. Ask the essential questions from Section 16, avoiding questions already answered.
6. Wait for my answers and approval before coding.

**Do not start implementation in your first response.**
