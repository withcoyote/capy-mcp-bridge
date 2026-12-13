# Verification

## Simplification audit implementation — December 13, 2026 (UTC)

Starting revision: `de41df9c6aa0a12b8bf1a545f21b1ae205addde1`. The integrated changes were checked on Node.js 24.24.0 with SQLite 3.54.1, the locked SDK 2.4.0 and esbuild 0.25.12. The current upstream input and qualification limits are recorded in [API provenance](../contracts/PROVENANCE.md).

| Check | Result |
| --- | --- |
| `npm run verify` | Source manifest, 834 tests and Worker build passed. The default test command now includes the 22 contract-audit tests. |
| `npm run test:serial` | The same 834 tests passed with concurrency one. |
| Compiled Worker over loopback HTTP | 40 requests passed, including synthetic ChatGPT and Claude registration, PKCE, owner review/confirmation, token exchange, discovery/catalog/status, legacy SSE, both byte limits, client pause and exact access revocation. Access used an ephemeral key and local mock; zero unexpected Worker fetches. |
| Current input download, retention and offline regeneration | `--fetch --save-openapi` passed both pins and saved the input outside the checkout; `--openapi` reproduced the same pinned contract without downloading it. |
| Policy-aware contract audit | 122 operations; three explicitly reported field-policy effects, zero remaining request or referenced-schema differences. This compares the new contract to its qualified source, not an unavailable prior raw source. |
| Health and status compatibility | 640 deterministic synthetic payload comparisons against the starting implementation matched, including profile/project boundaries, expiry, renewal and time thresholds. |
| MCP response compatibility | 82 synthetic response comparisons across supported ChatGPT and Claude modes matched status, headers and payload after normalizing the intentional server version correction from `0.3.0` to package version `0.1.1`. |
| Independent diagnostic review | 12 malformed, valid and refused calls across JSON and legacy SSE each produced one redacted outcome. Requests refused before tool dispatch remain observable. |

Local instrumentation measured the following. Binding calls are distinct from SQL statements inside a D1 batch. These counts and serialized fixture sizes do not establish hosted response-time or memory improvements.

| Path | Before | After |
| --- | --- | --- |
| MCP authorization entry | 3 database calls | 2 indexed reads of the exact access bearer |
| Health | 6 calls, 6 statements | 1 batch, 6 statements |
| Authenticated status | 13 calls, 13 statements | 1 batch, 9 statements |
| Eight-profile idle scheduler | 176 calls, 336 statements | 108 calls, 189 statements |
| 50-job summary query, serialized rows | 1,249,733 bytes | 12,403 bytes; identical public list output |
| Eight profile environments / 50 filtered issue rows | 17 / 100 registry parses | 1 / 1 |
| 51-comment change burst | 154 digests | 103; same 51 tracked and 50 reported changes |
| No-mention message fixture | 350 parser arrays | 0 |
| Repeated thread cursor | 6 synthetic GETs, incorrectly complete | 3 GETs, incomplete and retryable |

The scheduler probe runs the actual Worker `scheduled` entry point with synthetic identities and an in-memory database. It confirms one database-wide maintenance pass and eight scoped feedback backfills, with zero network requests. Authorization and post-I/O checks remain request-local. The default flags and optional operational modes remain; no general authorization or schema cache was added. Historical migrations remain available, and only the redundant index in the fresh-install schema was removed.

No hosted deployment, live Capy mutation, paid work, callback registration, migration of an existing database or release tag was performed for this update. Tests verify local bridge behavior, not hosted Cloudflare latency or real chat wake-ups.

## Capy 0.12 compatibility update — December 12, 2026 (UTC)

The source update was checked on Node.js 24.24.0, starting from `efb6a72ce44ad4b50f30418a6d999bf0dcd45f4a`. Runtime changes are recorded in `e5cd2a49d3b912007794391a56c550f10de0bf39`.

| Check | Result |
| --- | --- |
| Baseline `npm test` with the exact previous contract | 751 passed, zero failures. |
| Updated `npm test` | 757 passed, zero failures. Covers conversation reads and replies, Captain/project matching, target validation, project and ownership boundaries, held messages, sorting, and the existing regression suite. |
| `npm run build` | Passed. Worker SHA-256: `992dcaf31d18a2e7c18a9bfe4e21f46298fa774a6925edb274318f9fdbe65de2`. |
| Contract generation and verification | Passed with the reviewed local description and explicit `--fetch`. Both source and generated-file pins remain enforced. |
| Contract audit tests | 18 passed, zero failures. |
| Existing tool catalog comparison | No tool, existing input field, required-field rule or permission annotation removed. Added dock discovery, Captain crew creation and issue sorting. The issue cursor accepts the new formats. Execution target fields appear only with the operator setting and an unrestricted connection. |

The tests use synthetic Capy responses and local D1 stand-ins. They verify bridge behavior, not live device placement, permission grants or a production rollout. No fresh installation or live Capy write was performed for this update. The upstream comparison and its response-schema limit are recorded in [API provenance](../contracts/PROVENANCE.md).

## Dock discovery opt-in follow-up

The default catalogs now contain 70 tools (75 with all optional writes). An unrestricted connection gets dock discovery only with the exact execution-target setting `true`. Project-limited connections still cannot enumerate docks or choose execution targets. The default, opt-in and limited cases were checked with synthetic Capy responses; no requests were sent to the live Capy service. On Node.js 22.20.0: 757 tests, 18 contract-audit tests and the build passed. Worker SHA-256: `98aaad7e4832d3ae5996033266d0e52042f7b650e09ed3251c9c612ce2ad0a46`.

## Earlier evidence

Historical v0.1.0 package tests and earlier private deployments are separate evidence sources.

| Capability | Evidence |
| --- | --- |
| Local build and regression tests | Passed on clean source copies. |
| Cloudflare setup | A v0.1.0 test Worker with D1, secrets and Access was deployed; health and approval routes checked. |
| Claude | On the v0.1.0 test Worker, sign-in, owner approval, token issuance and a status call succeeded. No Capy key was installed. |
| ChatGPT | Daily use of earlier private builds; not connected to the fresh public package in the recorded test. |
| Live Capy reads and writes | Used with earlier private deployments; not verified on a fresh public-package install. |
| Dot wake-ups | Used with earlier private builds and ChatGPT only; optional notifications are off by default and not verified on a fresh install. |
| Other clients and skill loading | No real additional client or client skill loader tested. |

The Cloudflare and Claude package test was performed on December 10, 2026, with v0.1.0's single-step approval flow, not the later two-step approval page. The test infrastructure was removed. Do not treat that test as verification of a later build or full production installation.

See [compatibility](COMPATIBILITY.md), [installation](../INSTALL.md) and [releases](https://github.com/withcoyote/capy-mcp-bridge/releases). Report exact revisions, environments and scope for future checks without disclosing private data.
