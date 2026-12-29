# CleanPage · Ad & Clutter Filter

[简体中文](README.md) | English

**CleanPage · Ad & Clutter Filter** is a general-purpose page-cleaning extension for Microsoft Edge / Chromium (Manifest V3), with an English and Simplified Chinese interface.

It does one thing: hides promo cards, ad slots, floating overlays and video-page ads locally in your browser, and blocks common third-party ad requests. It never modifies remote accounts, never writes site blocklists or settings, and contains no site-specific tag or account blocking features.

> Settings stay on this device. CleanPage is an independent project and is not affiliated with, endorsed by, or connected to any website or service. Generic categories are used throughout the public docs; no real site names or trademarks are listed. `www.xxx.com` is a neutral placeholder and does not refer to any real website.

**Version 0.3.2** · [Changelog](CHANGELOG.md) · [Privacy Policy](docs/privacy-policy.md) · [Release Checklist](docs/release-checklist.md)

---

## Features

- **Five filter categories, individually switchable**
  - Feed & search promos: sponsored cards in feeds and commercial results/promo blocks on search-engine result pages.
  - Page ad slots: banners, sidebars, sponsored placeholders and common ad containers. General rules match class names and IDs on `ad` / `ads` token boundaries instead of relying on one site's naming.
  - Floating overlays & pop-ups: floating ads, blocking pop-ups and overlays.
  - Video-page promos: promos around the player, activity strips and in-player ad overlays.
  - Ad request blocking (advanced): blocks common third-party ad requests with the browser's native `declarativeNetRequest` static rules (including common overseas and Chinese ad networks); never blocks the page's own main-frame navigation.
- **Master switch**: pauses all filtering and disables the network ruleset at once; turn it back on to restore everything.
- **Per-site control**: pause or resume filtering per base domain with subdomain inheritance; shared-hosting subdomains are isolated so pausing one page does not pause the whole platform. While paused, no styles are injected, no elements are hidden, and network requests are not blocked by the extension. Use the sites button next to the master switch in the header to review all paused sites and restore one or all of them.
- **On-page feedback**: toggling the master switch, a filter category, or the current site briefly shows a small status toast on the page so you can confirm changes right where you are (the toast is never counted as hidden content).
- **Smart short-label detection**: only recognizes exact short labels on the page such as “Ad”, “Sponsored” or “Promoted”, then walks up to a reasonable card container. Ordinary body text that mentions those words is left alone.
- **Element picker with group mode**: click “Pick page element”, then click the content you want to hide. Use `↑` to widen the selection, `↓` to narrow it, and `Esc` or right-click to cancel. Besides hiding a single element, press `S` (or `Tab`) to switch to group mode and hide all elements sharing the same stable class selector at once (or hold `Shift` while clicking for a one-off group pick). Matching items are previewed with dashed outlines without modifying page element attributes; bare tag or unsafe structural matches (such as `main` or dialogs) are blocked with a warning. Changes take effect immediately after saving; hitting the custom-rule character limit shows a clear message instead of silently dropping input.
- **Custom hiding rules**: supports selectors, domain restrictions, exceptions and comments. Rules are validated line by line before saving with clear error messages. The rules dialog includes an “Insert current domain prefix” button and a live character count (12,000-character limit).
- **Fast startup and low page overhead**: built-in rules are compiled lazily per category and per-host filtering results are cached. Critical hiding CSS is injected first on load, while short-label marking runs asynchronously. Ordinary text updates (such as clocks and counters) no longer trigger full-page rescans, only added nodes are scanned incrementally, and switching UI language alone skips visual recalculation. The popup loads config and tab info in parallel and syncs external config changes live.
- **Per-page stats**: the popup shows the number of items hidden on the current page and the active rule count, mirrored on the toolbar badge (up to `99+`); stale badges are cleared when navigating to a new page or a page where scripts cannot be injected.
- **Bilingual interface**: follows the browser language by default (Chinese browsers show Chinese, English browsers show English), and can be switched anytime with the `中文 / EN` control in the popup footer. Page picker hints and rule validation errors follow the selected language too.
- **Popup footer version**: the centered footer line shows the resale notice followed by the version, e.g. “Free & open source · Not for resale · v0.3.2”.

### Supported page types

Two rule sets are bundled:

1. **General rules**: apply to all `http` / `https` web pages, covering common ad-slot naming, `ad-*` / `ads-*` / `*-ad` token-boundary class names and IDs, common ad-slot attributes and standard ad-slot structures. Token-boundary matching avoids false positives on normal names such as `head-banner`, `download-card` or `address-book`, and never hides ordinary navigation links.
2. **Site-specific rules**: matched by domain and add selectors for common page structures such as video communities, short-video sites, social feeds, general marketplaces, mobile shopping, illustration communities, model-sharing and AI model communities, plus structured promo filtering on search-engine result pages (scoped to the relevant search site only and leaving other sites and sub-services untouched). Domain lists and selectors exist only in the extension's rule source, never in user-facing UI, docs or store copy.

> Category isolation: general `ad-*` rules exclude overlay and player-page class names, so turning off “Floating overlays & pop-ups” or “Video-page promos” alone restores the corresponding elements.

---

## Install (unpacked)

1. Open `edge://extensions/` in Microsoft Edge (or the extension page in another Chromium browser).
2. Turn on Developer mode.
3. Click **Load unpacked** and select `dist/cleanpage-ad-filter-edge-v0.3.2/`.
4. Open any web page and click the CleanPage toolbar icon to see the current site status.

You can also download the single `cleanpage-ad-filter-edge-v0.3.2.zip` from GitHub Releases and load the unzipped folder. (The `dist/cleanpage-ad-filter-store-v0.3.2.zip` produced by local builds has `manifest.json` at the zip root and is only for developer store submission, not attached to Releases.)

> Note: the extension does not request `host_permissions`. Element hiding is handled by the content script declared in the manifest. Reading the current host name, sending stats and re-injecting the content script from the popup rely on `activeTab` + `scripting` (granted when the user clicks the extension icon). If a page that was already open has not picked up the extension after installation, refresh the page or click the extension icon once.

---

## Usage

### Popup

From top to bottom:

1. Brand mark, the **paused sites** button (with count badge) and the **master switch** at the top right.
2. **Current site** card: host name, rule-type badge (General rules / Site-specific rules / Paused on this site), site switch, hidden count on this page and active-rule summary.
3. **Filters**: four visual categories plus “Ad request blocking” below the divider.
4. **Pick page element** and **Custom rules** (with rule-count badge).
5. Footer: `Settings stay on this device`, language switch (`中文 / EN`), version, and `Free & open source · Not for resale`.

### Custom rule syntax

One rule per line:

| Syntax | Meaning | Example |
| --- | --- | --- |
| `selector` / `##selector` | Hide matching elements on every site | `##.ad-banner` |
| `domain##selector` | Hide on a domain and its subdomains | `www.xxx.com##.sponsor-card` |
| `domain1,domain2##selector` | Share one rule across domains | `www.xxx.com,m.xxx.com##.promo` |
| `domain#@#selector` | Exception: cancel a hiding rule on a domain | `www.xxx.com#@#.ad-banner` |
| `~domain##selector` | Apply everywhere except the listed domain | `~www.xxx.com##.ad-banner` |
| `! comment` | Ignored comment | `! note` |

> All domains in the table are placeholders and do not refer to any real website.

Limits and safety rules:

- Only CSS selectors that **hide page elements** are accepted; scripts, network rules and element replacement are not supported.
- Whole-page hiding (`html` / `body`), targeting the extension's own UI, injecting scripts and extension-scheme access (such as `chrome-extension:` or `javascript:`) are rejected.
- `:has()` is supported; the legacy `:-abp-has` form is normalized to `:has`.
- Up to 12,000 characters are stored. Every line is checked for CSS syntax before saving; invalid lines disable saving with localized feedback.

---

## Permissions & privacy

| Permission | Purpose |
| --- | --- |
| `storage` | Saves settings (switches, UI language, paused sites, custom rules) locally in `chrome.storage.local`. |
| `activeTab` | Reads the current tab's host name when the user clicks the extension icon and re-injects the content script when needed. |
| `scripting` | Works with `activeTab` to re-inject the content script and styles into the current tab. |
| `declarativeNetRequest` | Enables / disables the bundled static ad-request ruleset and adds high-priority allow rules for paused sites. |

No `host_permissions`, no `tabs`, `webRequest`, `cookies`, `history` or `downloads`. No remote code or remote configuration is loaded.

---

## Privacy

- No browsing history, page content or personal information is collected, uploaded or shared.
- No analytics, crash reporting, ad SDK, remote configuration or account system.
- All rules run locally and all settings stay on this device.
- See [`docs/privacy-policy.md`](docs/privacy-policy.md) for details.

---

## Project layout & desktop-app path

```
extension/
  manifest.json              MV3 manifest
  background.js              service worker: ruleset sync, paused-site allow rules, badge
  core/                      browser-UI-independent core modules (pure JavaScript)
    domains.js               host normalization, validation, base-domain extraction, matching
    i18n.js                  Chinese/English copy and language resolution (no DOM / chrome dependency)
    adfilters.js             rule parsing, compilation, per-host filtering, CSS generation, validation
    builtin-rules.js         built-in categories, site-specific rules, smart-label dictionary
    network-rules.js         third-party ad hosts and scoped path rules -> DNR rules
    config.js                config model, defaults, pure normalization, local read/write
  content/
    content.js               page content script: style injection, smart labels, picker, stats
    content.css              hiding markers, picker and toast styles
  popup/                     popup UI (HTML / CSS / JS)
  _locales/                  Simplified Chinese and English manifest strings
  icons/                     16 / 32 / 48 / 128 icons
  rules/network-rules.json   generated static DNR ruleset
  LICENSE / NOTICE.txt       license and copyright notice shipped with the extension
docs/
  privacy-policy.md          privacy policy (Chinese & English)
  architecture.md            architecture and desktop-app notes
  release-checklist.md       GitHub and Edge store release checklist
store-assets/                store copy and promotional images
tools/
  build.mjs                  generate network rules, copy dist, build both zips
  make-icons.py              render extension icons and store logo
  make-store-images.mjs      render store promo images and screenshots
tests/
  unit-core.test.mjs         core logic and public-copy unit tests
  e2e-cdp.mjs                offline headless-Edge end-to-end tests
  fixtures/                  local HTTPS pages (tests only)
  artifacts/                 test logs and screenshots
CHANGELOG.md                 release notes
LICENSE                      PolyForm Noncommercial License 1.0.0
NOTICE.txt                   copyright, official sources and anti-resale notice
```

### Keeping a desktop-app path open

- Everything under `core/` — rule parsing, host matching, config normalization, network-rule generation and bilingual dictionaries — consists of pure functions with no DOM or extension UI dependency, and can be reused directly inside an Electron / Tauri / WebView shell.
- Browser-specific capabilities are isolated in a few adapters: `background.js` (rulesets and session allow rules), `loadConfig/saveConfig` in `config.js`, and the style injection and message interface in `content.js`.
- A future desktop app can keep `core/` and the page-scanning logic, replacing only the three platform adapters: storage, network blocking and popup entry.

See [`docs/architecture.md`](docs/architecture.md) for details.

---

## Development & tests

Requires Node.js 22+, Python 3 (only when regenerating icons with Pillow), and Microsoft Edge 159+ for E2E tests.

```powershell
# Build: generate rules/network-rules.json, copy dist, build both zips
node tools/build.mjs

# Core logic and public-copy unit tests (27 tests)
node --test tests/unit-core.test.mjs

# Offline E2E: headless Edge + local HTTPS fixtures + temporary test extension copy (132 tests)
node tests/e2e-cdp.mjs
```

Notes:

- E2E tests run fully offline: fixture domains are mapped to `127.0.0.1` via `--host-resolver-rules`, and a self-signed test certificate under `tests/fixtures/tls/` is used with `--ignore-certificate-errors`. That certificate is for local testing only and never enters `extension/` or any release package.
- The test copy temporarily adds `host_permissions` to simulate the page access granted by `activeTab` after the user clicks the extension icon; the production `manifest.json` does not contain that permission.
- `tests/probe-sites.mjs` is a read-only research script used during development and is not shipped with the extension.

---

## License & anti-resale notice

This project is licensed under the **PolyForm Noncommercial License 1.0.0** (© 2026 shilibushiyang).

- Personal, noncommercial use, modification and sharing are allowed.
- **Resale, paid sale, paid distribution or any commercial use is prohibited.**
- Keep `LICENSE`, `NOTICE.txt` and the copyright headers in source files when redistributing.
- CleanPage is **free and open source**. The only official sources are the GitHub repository and the Microsoft Edge Add-ons store listing. If you paid for this extension, you received an unauthorized copy — request a refund and report the seller.
- Public copy, UI and store assets never display real website names or trademarks; site adaptations in the rule source are for local hiding only and do not imply any partnership or endorsement.

See [`LICENSE`](LICENSE) and [`NOTICE.txt`](NOTICE.txt). Project home: <https://github.com/shilibushiyang/cleanpage-ad-filter>. Release steps: [`docs/release-checklist.md`](docs/release-checklist.md).