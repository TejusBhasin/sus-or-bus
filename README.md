## Sus or Bus

**Is it bussin, or is it sus?**

Sus or Bus checks links, emails, code, documents, and plain text for scams, phishing, and other sketchy behavior — then gives you one honest verdict: **BUS** (safe, legit) or **SUS** (suspicious, unsafe).

Try it live at **https://susorbus.com**

Sus or Bus is following the MIT license for the Congressional App Challenge and US Government + affiliates, but custom sourced for everone else. No keys, credentials, or secrets are committed to this repository; everything sensitive is managed on the hosting platform.

<img width="1470" height="800" alt="Screenshot 2026-09-28 at 9 05 27 PM" src="https://github.com/user-attachments/assets/4303d81a-777e-428b-b018-8ff14b9d8316" />


## What it does

Paste any of these in and get an instant safety report:

- **Links** — the page is fetched server-side and checked: redirect chain, HTTPS, security headers, third-party trackers, forms and where they submit, inline script obfuscation, the shape of the address itself, and the site's own terms and privacy pages
- **HTML** — static analysis of the markup: forms, iframes, trackers, obfuscated inline scripts, meta-refresh forwards, mixed content
- **Code** — static pattern review for `eval`/`exec`, downloads piped into a shell, cookie writing paired with network or redirect calls, key listeners, large encoded blobs
- **Emails** — phishing and social-engineering patterns, lookalike and shortener links, From/Reply-To mismatches, and the advance-fee giveaway structure (free goods, an up-front fee, an off-channel reply, a request for personal details)
- **Text** — scam wording, manufactured urgency, untraceable payment rails, credential requests
- **Terms & privacy policies** — pasted policy text scored for selling data, third-party sharing, arbitration clauses, retention and deletion rights
- **Documents** — uploaded files are checked when they contain readable text; binary formats are reported as unreadable rather than guessed at

Every report gives you:

- a **0–100 safety score** with the BUS/SUS verdict
- findings written two ways — plain language in **simple** mode, security-savvy detail in **nerd** mode
- trackers, data-collection practices, and detected technologies
- a source-code viewer for analyzed HTML/code
- **safer alternatives** — 3–5 reputable sites suggested when a site is rated SUS
- shareable links, PDF export, and one-click re-scan

## How the analysis works

Deterministic and rule-based: **no LLM, no AI model, no external reputation API, and no per-scan credits.** Two engines do the work:

- a heuristic site engine (`base44/shared/scan/`) that turns observations about a fetched page into weighted findings and a score
- a pattern engine (`base44/shared/scanEngine.ts`) for pasted HTML, code, email, text and policy documents

The same input always produces the same verdict. Every finding cites something that was actually observed; a check that could not run is reported as not run, never as a pass. Report wording is assembled from a stored phrase pool (`ResultVariation`) picked by a stable hash, so summaries vary between reports without a model writing them.

## What is not checked

- **Images and screenshots** — not supported. There is no OCR or vision step; type or paste the text instead.
- **Binary documents** — PDFs, images and Office files can be uploaded, but their contents are not read. The report says the file is unverified instead of implying it was reviewed.
- **Email attachments** — paste the body text; attachments are not opened.
- **Pages behind a login**, and pages whose bot protection answers with a challenge page: the verdict then rests on the address and the response headers only, and the report says exactly that.
- **Execution of any kind** — nothing is run, sandboxed or detonated, and download links are not opened.

## The browser extension

The extension (Chrome + Safari, in `extension/`) brings the same checks to your browsing:

- clicks on links to other sites get scanned before you land; a corner popup shows the verdict with Continue / Cancel
- opening a SUS site directly (typed address, bookmark, pinned tab) triggers a full-screen report
- "Don't ask again" whitelisting for sites you trust
- an optional account that syncs your whitelist/blacklist between the extension and the website
- It works on the same backend, with the extension and website communicating with eachother


## How a scan works

1. The frontend (`src/pages/Home.jsx`) sends the input to the `analyzeContent` backend function
2. URLs are normalized, and every redirect hop is re-validated before it is followed (SSRF-safe, byte-capped)
3. The page is fetched and run through the rule engine: address, response headers, static HTML, and the site's own policy pages
4. Findings are scored with the fixed penalty model, the summary is picked deterministically, and the result is saved as a `Report` record
5. The frontend renders it (`src/pages/Report.jsx`)

Every scan runs fresh — there is no shared result cache, because the deterministic engine costs nothing to re-run.

Account sync is its own little system: the website and the extension each hold the user's whitelist/blacklist, and the `accountLists` function merges the two sides without losing changes from either one.

## License
Custom Sourced for all (See (`license`)
[MIT](LICENSE) for the Congressional App Challenge, as well as the US Government + Affiliates © 2026 Tejus Bhasin
