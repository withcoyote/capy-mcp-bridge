# Review changes to the Capy API description

Run these commands from the repository root. Supply a locally generated contract and a candidate description you obtained separately. Keep both files private. The audit reads local files and writes a JSON report to stdout. It neither downloads an API description nor changes a pin, a tool grant or the generated contract.

```sh
node tools/contract-audit/audit.mjs contracts/contract.json /private/candidate.json
node tools/contract-audit/audit.mjs contracts/contract.json /private/candidate.json \
  --field-policy contracts/field-policy.csv --check
```

Use the **raw comparison** to inspect published operation IDs, HTTP methods, paths and top-level request field names and requiredness. A generated contract already reflects bridge policy, so this report can show differences even for the same source bytes. For example, a field the bridge withholds appears as an added field in the published description.

Use **`--field-policy FILE`** with the field policy used for the pinned contract. For matching operation IDs the audit applies the generator's request transformations in memory. The report separates their effects from changes to the resulting requests.

- `policyEffects` shows how the projection changes published fields, such as removing a denied field or making an optional parameter mandatory.
- `changed` compares routes and top-level fields after projection. With no such changes, other request differences (including inline types) go to `manualReview`. Unsupported constructs such as path-level parameters also require review.
- `changedSchemas` lists added, removed or changed referenced request schemas. A change can be as small as an annotation or array ordering. Inspect the underlying documents before judging compatibility.
- `added`, `removed` and `missingOperationIds` still record unexpected operations, including HTTP methods outside the generator's supported set.

The report includes SHA-256 hashes of every supplied file. With `--check`, exit code 0 means no findings within the selected scope, and 1 means at least one finding. Policy effects alone do not fail the projected check. Without `--check`, a completed report exits 0. Exit code 2 means the inputs could not be compared, including an invalid policy or a rule that no longer matches. Run the raw comparison to investigate.

Neither mode establishes upstream compatibility. Response schemas, authentication, behavior and runtime access controls need separate review. A denied field has no retained schema to compare. Use both reports when reviewing policy changes. The [release checks](../../contracts/PROVENANCE.md) still require the exact reviewed source and generated hashes.

Run `npm run test:audit` to exercise the audit offline with invented fixtures.
