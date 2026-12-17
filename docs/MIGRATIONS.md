# Database schema

## New installs

Run `schema.sql` once on an empty D1 database. It is the complete schema for this version, including the sign-in column below. Nothing else needs applying.

## Existing installations and retained SQL paths

| Files | Role |
|---|---|
| `migrations/0001-dot2.sql` | Historical upgrade for the pre-Dot 2 schema. Skip this if the database already has the Dot 2 changes. |
| `migrations/single-endpoint.json` | Ordered upgrade for the specific Dot 2 starting state described in the plan. It selects `identities-schema.sql`, `migrations/0002-legacy-identities.sql`, `ownership-schema.sql`, `owned-creation-schema.sql` and `work-feedback-schema.sql`. |
| `migrations/0002-ownership.sql`, `migrations/0003-owned-creation.sql` | Compatibility copies of the two root ownership and creation fragments. The plan selects the root paths. Never apply both copies. |
| `legacy-identities-schema.sql`, `oauth-hardening-schema.sql`, `chat-routing-schema.sql`, `crew-schema.sql`, `crew-events-schema.sql` | Historical fragments kept for installations that may reference those names. They are outside the ordered plan. |
| `crew-connection-delegation-schema.sql` | Optional feature outside v0.1. Leave it unapplied on a standard installation. |
| `migrations/0004-requested-identity.sql` | **Required** for this version on every database created before it, including one upgraded with the plan above. Adds the nullable `oauth_requests.requested_identity_id` column, which stores the connection a sign-in asked for on the sign-in page. Apply it once, before deploying this version: the previous Worker keeps working with the column added, but this version cannot start a sign-in without it. A second run fails with "duplicate column name" and changes nothing. |

The [migration test](../tests/dot2-migration.test.mjs) applies the historical Dot 2 migration, the ordered plan and `0004-requested-identity.sql` to a synthetic database, checks retained records and compares table columns with a fresh install. [Legacy identity tests](../tests/legacy-identity-isolation.test.mjs) also check retained ciphertext. These checks cover specific upgrade sequences. They do not establish that every standalone fragment has been exercised or can be applied in arbitrary order.

## Upgrading an older database

There is no version number in the database; read the actual tables and columns first. Take a D1 Time Travel bookmark before any change. The upgrades change primary keys, so the Worker version from before an upgrade cannot run against the upgraded database: restoring the bookmark is the only way back, and it discards whatever was written after it. Stop the cron trigger and wait for running requests to finish before applying anything.

## Rolling back a Worker version

A Worker built from this release needs the schema of this release. Roll back only to a version made for the same schema.
