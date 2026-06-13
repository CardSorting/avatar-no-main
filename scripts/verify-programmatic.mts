/**
 * Verifies the programmatic generation expander (ProgrammaticGeneration.expand).
 * Pure expansion logic — no dispatch, no network.
 *
 * Run: npx tsx scripts/verify-programmatic.mts
 */
const { expand } = await import("../src/lib/batches/orchestration/programmatic.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}
function specsOf(res: { ok: boolean }) {
  if (!res.ok) {
    console.error("expected ok, got", res);
    process.exit(1);
  }
  return (res as { ok: true; specs: Array<{ prompt: string; styleEdits: unknown[] }> }).specs;
}

// --- 1. cartesian product of variables × variants ---
{
  const res = expand({
    promptTemplate: "A {{style}} avatar of a {{subject}}",
    variables: { style: ["cinematic", "editorial"], subject: ["founder", "designer"] },
    variants: 2,
  });
  const specs = specsOf(res);
  assert(specs.length === 8, `2 styles × 2 subjects × 2 variants = 8 jobs (got ${specs.length})`);
  assert(
    specs.every((s) => !/\{\{/.test(s.prompt)),
    "all placeholders resolved",
  );
  assert(
    specs.some((s) => s.prompt === "A cinematic avatar of a founder"),
    "a known combination renders correctly",
  );
}

// --- 2. zip strategy pairs values by index ---
{
  const res = expand({
    promptTemplate: "{{a}}-{{b}}",
    variables: { a: ["1", "2", "3"], b: ["x", "y", "z"] },
    strategy: "zip",
  });
  const specs = specsOf(res);
  assert(specs.length === 3, `zip of 3+3 = 3 jobs (got ${specs.length})`);
  const prompts = specs.map((s) => s.prompt).sort();
  assert(JSON.stringify(prompts) === JSON.stringify(["1-x", "2-y", "3-z"]), "zip pairs by index");
}

// --- 3. zip with mismatched lengths errors ---
{
  const res = expand({ promptTemplate: "{{a}}{{b}}", variables: { a: ["1", "2"], b: ["x"] }, strategy: "zip" });
  assert(!res.ok && res.error === "invalid_zip_variables", "mismatched zip lengths rejected");
}

// --- 4. matrix exclude + include rows ---
{
  const res = expand({
    promptTemplate: "{{x}}{{y}}",
    variables: { x: ["a", "b"], y: ["1", "2"] },
    exclude: [{ x: "a", y: "2" }],
    include: [{ x: "z", y: "9" }],
  });
  const specs = specsOf(res);
  const prompts = specs.map((s) => s.prompt).sort();
  // cartesian {a1,a2,b1,b2} minus a2, plus include z9 => a1,b1,b2,z9
  assert(JSON.stringify(prompts) === JSON.stringify(["a1", "b1", "b2", "z9"]), "exclude drops + include adds rows");
}

// --- 5. unresolved template variable rejected ---
{
  const res = expand({ promptTemplate: "A {{unknown}} thing", variables: { style: ["x"] } });
  assert(!res.ok && res.error === "unresolved_template_variables", "unknown placeholder rejected");
}

// --- 6. {{variant}} / {{index}} placeholders are allowed ---
{
  const res = expand({ promptTemplate: "v{{variant}}-i{{index}}", variants: 3 });
  const specs = specsOf(res);
  assert(specs.length === 3, "3 variants → 3 jobs");
  assert(specs[0].prompt === "v1-i1" && specs[2].prompt === "v3-i3", "variant/index render");
}

// --- 7. static style edits attach to the base ---
{
  const res = expand({
    promptTemplate: "base portrait",
    styleEdits: [
      { id: "neon", prompt: "make it neon" },
      { id: "ink", prompt: "make it ink" },
    ],
  });
  const specs = specsOf(res);
  assert(specs.length === 1, "one base job");
  const edits = specs[0].styleEdits as Array<{ id: string; prompt: string }>;
  assert(edits.length === 2, "two style edits");
  assert(edits[0].id === "neon" && edits[1].id === "ink", "static edit ids preserved");
}

// --- 8. style-edit recipe expands across variables ---
{
  const res = expand({
    promptTemplate: "base",
    styleEditRecipe: {
      promptTemplate: "in {{palette}} palette",
      idTemplate: "pal_{{palette}}",
      variables: { palette: ["warm", "cool", "mono"] },
    },
  });
  const specs = specsOf(res);
  const edits = specs[0].styleEdits as Array<{ id: string; prompt: string }>;
  assert(edits.length === 3, `style-edit recipe expanded to 3 edits (got ${edits.length})`);
  assert(edits.map((e) => e.id).sort().join(",") === "pal_cool,pal_mono,pal_warm", "edit ids from idTemplate");
}

// --- 9. collection tiers build a parent→child tree ---
{
  const res = expand({
    promptTemplate: "base portrait",
    collectionTiers: [
      { tier: 1, styleEdits: [{ id: "a", prompt: "tier1 a" }, { id: "b", prompt: "tier1 b" }] },
      { tier: 2, parentTier: 1, styleEdits: [{ id: "x", prompt: "tier2 x" }] },
    ],
  });
  const specs = specsOf(res);
  const edits = specs[0].styleEdits as Array<{ id: string; tier: number; parentStyleId: string | null }>;
  const tier1 = edits.filter((e) => e.tier === 1);
  const tier2 = edits.filter((e) => e.tier === 2);
  assert(tier1.length === 2, "tier 1 has 2 edits");
  // tier 2 has one edit per tier-1 parent (2 parents → 2 children)
  assert(tier2.length === 2, `tier 2 fans out per parent (got ${tier2.length})`);
  assert(tier2.every((e) => e.parentStyleId != null), "tier 2 edits reference a parent style id");
  const parentIds = new Set(tier1.map((e) => e.id));
  assert(tier2.every((e) => parentIds.has(e.parentStyleId as string)), "tier 2 parents are tier 1 edit ids");
}

// --- 10. invalid tier chain rejected (gap in tiers) ---
{
  const res = expand({
    promptTemplate: "base",
    collectionTiers: [
      { tier: 1, styleEdits: [{ id: "a", prompt: "a" }] },
      { tier: 3, parentTier: 1, styleEdits: [{ id: "b", prompt: "b" }] },
    ],
  });
  assert(!res.ok && res.error === "invalid_collection_tiers", "non-contiguous tier chain rejected");
}

// --- 11. recipe set (multiple recipes) ---
{
  const res = expand({
    recipes: [
      { promptTemplate: "A {{s}}", variables: { s: ["cat", "dog"] } },
      { promptTemplate: "B {{n}}", variables: { n: ["1"] } },
    ],
  });
  const specs = specsOf(res);
  assert(specs.length === 3, `recipe set expands all recipes (2 + 1 = 3, got ${specs.length})`);
}

// --- 12. too many jobs rejected (job count, not per-variable values) ---
{
  // 11 × 10 = 110 combinations > maxJobs 100, each variable under the per-var cap.
  const a = Array.from({ length: 11 }, (_, i) => `a${i}`);
  const b = Array.from({ length: 10 }, (_, i) => `b${i}`);
  const res = expand({ promptTemplate: "{{a}}-{{b}}", variables: { a, b } }, { maxJobs: 100 });
  assert(!res.ok && res.error === "too_many_jobs", "exceeding maxJobs rejected");
}

// --- 13. procedural recipes are explicitly unsupported ---
{
  const res = expand({ procedural: true, count: 3 });
  assert(!res.ok && res.error === "procedural_unsupported", "procedural (LLM) recipe returns procedural_unsupported");
}

// --- 14. missing template rejected ---
{
  const res = expand({ variables: { x: ["a"] } });
  assert(!res.ok && res.error === "missing_prompt_template", "missing prompt template rejected");
}

console.log("\nALL PROGRAMMATIC CHECKS PASSED");
