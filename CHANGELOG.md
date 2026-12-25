# Changelog

All notable changes to **StaticGhost** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### ✨ Added

* **Move to Ghost 6**: A button for projects on Ghost 5. It upgrades a copy, checks the counts of posts, pages, tags, and members, and keeps the Ghost 5 container and volume. If anything fails, the Ghost 5 blog is started again.
* **Search index**: Each post now carries `published_at`, `feature_image`, and `reading_time` (minutes).

### 🔄 Changed

* **New projects use Ghost 6.**
* **Start checks the data first**: When only a project's volume is left, it opens with the Ghost version that wrote it, so Ghost 5 data is never upgraded without a copy.

### 🛠️ Fixed

* **Blogs with over 100 posts**: Posts are fetched page by page, because Ghost 6 sends at most 100 at a time.
* **Failed exports**: An export with an API key stops with an error if Ghost cannot be read or has no posts. Previously it wrote made-up sample posts.
* **Amazon links**: The affiliate disclosure includes the sentence that Amazon Associates requires.
* **Images in exported posts**: Images uploaded to the local Ghost are now copied into the export and linked relatively. Previously they pointed at `localhost` and were broken for every visitor. Images that cannot be copied are listed in the export result.
* **Links between posts**: Now point at the exported pages, and video thumbnails are copied like other images.
* **Home page description**: Uses the blog's name instead of fixed product wording.
* **Local addresses**: `?ref=localhost` is removed from outbound links, and `og:image` is always an absolute URL.
* **Affiliate disclosure**: Shown only on posts that contain affiliate links.
* **Excerpts**: Search results, RSS, and meta descriptions end on a whole word.
* **Code samples**: `$` sequences in a post are no longer altered during export.
* **Feature image**: Shown under the post title. Dates are written out in full.
* **Dependencies**: Electron and other packages updated to releases with published security fixes.

## [1.1.0] - 2026-09-03

### 🚨 Security & Breaking Changes

* **Strict Loopback Port Scoping (`127.0.0.1`)**: Container ports published via `DockerGhost.buildPortArg()` now bind strictly to `127.0.0.1` instead of `0.0.0.0`. 
  * *Impact:* Ghost and File Browser containers are no longer reachable from external network interfaces or local LAN peers, closing an attack surface that could bypass host-level packet filtering.
  * *Breaking Behavior:* If you previously accessed your local development Ghost container from other devices on your local network (e.g. mobile testing on LAN), that access is intentionally blocked. Use an authorized tunneling mechanism (such as Cloudflare Tunnel) to expose instances securely.
* **Anchored Container Status Filtering**: Container status and inspect operations now use strict regex anchors (`name=^<container-name>$`) with escaped metacharacters via `DockerGhost.buildNameFilter()`. Sibling containers sharing common substrings (e.g., `blog` vs `blog-filebrowser`) will no longer merge status outputs or conflict during container lifecycle management.
* **Native WebCrypto Migration & CDN Removal**: Password-protected posts now use the platform-native WebCrypto API (`crypto.subtle`) with authenticated AES-256-GCM and PBKDF2-HMAC-SHA256 (600,000 iterations). In v1.0.0, protected posts loaded CryptoJS from a public CDN (`cdnjs.cloudflare.com`) on every post view with only 10,000 iterations; that third-party network dependency and visitor IP disclosure have been eliminated.
* **Exported-Site Analytics Flipped to Opt-In**: Removed the default third-party Cloudflare Web Analytics beacon script from exported HTML pages. Analytics injection is now strictly opt-in (`options.analyticsScript` required); default exports contain zero third-party tracking scripts.

### 📜 Licensing

* **Operative AGPL-3.0-only Public License**: `LICENSE` is now the verbatim GNU AGPLv3 (AGPL-3.0-only); commercial licensing by separate agreement. Previous public metadata advertised MIT with no LICENSE file; that was incorrect.

### 🚀 Added

* **In-App Update Notifications**: In-app update notifications from GitHub Releases; updates download and install only when you click. The startup check can be turned off in Settings.
* **Time-Boxed File Browser Session Engine (`lib/filebrowser-timer.js`)**:
  * Implemented session timer controls: 15-minute default session, +15-minute extend step, and a 2-hour hard maximum cap calculated from initial startup timestamp.
  * Container image strictly pinned to `filebrowser/filebrowser:v2.30.0` to eliminate supply-chain drift.
  * Added automated startup and shutdown container sweeps to terminate orphaned browser instances.
* **Structured Observability & Distributed Tracing (`lib/logger.js`)**:
  * Single-line JSON logger emitting structured fields (`timestamp`, `service`, `level`, `message`, `requestId`, `durationMs`, `endpoint`, `customerId`, `exception`, `metadata`).
  * Added OpenTelemetry-compatible `startSpan()` tracing wrappers with automatic duration calculation for static compilation and export jobs.
* **Documentation Architecture**: Public documentation suite covering architecture specifications (`docs/architecture/`), standard operating procedures (`docs/sop/`), and compliance hygiene (`docs/compliance_and_ethics/`).
* **Automated Verification Suite Expansion (`test-suite.js`)**:
  * Test Suite 7: Validates structured JSON logging format and distributed trace span lifecycle.
  * Test Suite 8: Validates file browser session timer math, extension clamps, and container sweep patterns.
  * Docker security suite: Validates regex name anchoring and loopback port string construction.
* **Installer Compilation & Dynamic Versioning**:
  * Added dynamic `appVersion` rendering in the renderer UI.
  * Configured NSIS target artifact name (`StaticGhost Setup ${version}.exe`).
* **Design & Repository Protection**:
  * Allowlisted and tracked `SITE_VISUAL_PATTERNS.md` defining reusable UI patterns (P-1 scrollytelling, P-2 framed screenshots, P-3 caption voice).
  * Hardened `./scripts/repo-guard.sh` and CI workflows with SVG path coordinate exclusions and explicit LF line ending enforcement.

### 🛠️ Fixed & Improved

* **Production Site URL in Newsletter Links**: Passed `options.siteUrl` into the Docker Ghost container `url` environment variable so newsletter previews format links with the target production domain rather than `localhost`.
* **Ghost 2FA Staff Verification Disabled on Localhost**: Added `security__staffDeviceVerification=false` environment configuration to prevent local test accounts from being locked out by email verification prompts on development containers.
* **Mail Transport Timeout Prevention**: Set `mail__transport=stub` and `mail__from=noreply@localhost` to resolve background mail transport timeouts during newsletter compilation.
* **UI & Layout Separation**:
  * Split Mode A Docker container administration and Cloudflare Tunnel Pro management into dedicated interface views.
  * Cleaned container state indicators (`Exited` normalized to `Stopped`).
  * Separated real-time action feedback from persistent container status lines.

### 📦 Binary Distribution Notice

* `StaticGhost Setup 1.1.0.exe` is distributed as an unsigned Windows executable. Code-signing certificates are scheduled for subsequent release phases. Verify SHA256 checksums when distributing release binaries.

---

## [1.0.0] - 2026-08-05

> **Removed:** the v1.0.0 installer was removed from GitHub Releases on 2026-09-22. It bound local containers to all network interfaces and loaded CryptoJS from a CDN. If you installed it, uninstall it and upgrade to 1.1.0.

### 🚀 Initial Production Release

* **Desktop Application**: Electron-based interface for managing local Ghost instances via Docker and exporting complete static HTML sites.
* **Client-Side Content Encryption (Legacy)**: AES password protection utilizing CryptoJS loaded from a public CDN (`cdnjs.cloudflare.com`) with 10,000 PBKDF2 iterations. *(Replaced by native WebCrypto in 1.1.0.)*
* **Licensing (as published)**: This release's public metadata advertised the MIT license, but no `LICENSE` file was included, which left the licensing terms unclear. Corrected in 1.1.0: see *Licensing* above.
* **Static Export Engine**: Clean HTML rendering, custom header/footer template injection, Pagefind client-side search indexing, and automated RSS/Sitemap XML generation.
* **Compliance & Legal Protections**: Integrated FTC affiliate disclosure banners and automated `rel="sponsored nofollow noopener"` link attribute tagging.
