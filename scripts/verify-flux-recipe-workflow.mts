/**
 * Workflow test using `flux-2-klein-9b` (distilled fast model, 25 steps)
 * based on the recipe strategy from collection/recipes.json.
 *
 * Run: npx tsx scripts/verify-flux-recipe-workflow.mts
 * Run (Mock Mode): OPENROUTER_MOCK=1 npx tsx scripts/verify-flux-recipe-workflow.mts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const collectionDir = path.join(root, "collection");
const recipesPath = path.join(collectionDir, "recipes.json");

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

// Load env files
loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, ".env.local"));

const isMock = process.env.OPENROUTER_MOCK === "1" || process.env.MOCK === "1";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

function sentence(line?: string | null): string {
  if (!line) return "";
  const trimmed = line.trim();
  if (!trimmed) return "";
  return trimmed.endsWith(".") ? trimmed : `${trimmed}.`;
}

function buildRecipePrompt(basePrompt: string, recipe: any): string {
  const parts: string[] = [sentence(basePrompt)];
  
  if (recipe.facial_expression?.description) {
    parts.push(sentence(`facial expression showing ${recipe.facial_expression.description}`));
  }
  if (recipe.costume_visible_region_only?.description) {
    parts.push(sentence(`wearing costume: ${recipe.costume_visible_region_only.description}`));
  }
  if (recipe.accessories) {
    const accs: string[] = [];
    const a = recipe.accessories;
    if (a.primary) accs.push(`primary ${a.primary}`);
    if (a.secondary) accs.push(`secondary ${a.secondary}`);
    if (a.micro_details) accs.push(`micro details of ${a.micro_details}`);
    if (a.material_notes) accs.push(`materials: ${a.material_notes}`);
    if (accs.length > 0) {
      parts.push(sentence(`accessories: ${accs.join(", ")}`));
    }
  }
  if (recipe.vfx_sfx?.description) {
    parts.push(sentence(`visual effects: ${recipe.vfx_sfx.description}`));
  }
  if (recipe.additional_elements?.description) {
    parts.push(sentence(`additional elements: ${recipe.additional_elements.description}`));
  }
  if (recipe.background?.description) {
    parts.push(sentence(`background: ${recipe.background.description}`));
  }

  return parts.filter(Boolean).join(" ");
}

async function main() {
  console.log("Initializing flux-2-klein-9b recipe workflow test...");
  console.log(`  recipes file: ${recipesPath}`);
  console.log(`  mode: ${isMock ? "MOCK" : "LIVE"}`);

  assert(fs.existsSync(recipesPath), "recipes.json exists");
  const data = JSON.parse(fs.readFileSync(recipesPath, "utf8"));
  const basePrompt = data.basePrompt;
  assert(typeof basePrompt === "string" && basePrompt.length > 0, "basePrompt is a valid string");
  
  const styleEdits = data.styleEdits || [];
  assert(styleEdits.length > 0, "has styleEdits");

  const { generateAdminImage, downloadImageBytes, adminGenerationConfigured } = await import(
    "../src/lib/generation/admin-generation.ts"
  );

  if (!isMock) {
    assert(adminGenerationConfigured(), "ADMIN_GENERATION_KEY is configured in .env");
  }

  for (const edit of styleEdits) {
    const recipeId = edit.id;
    const recipe = edit.recipe;
    console.log(`\nProcessing style edit: ${recipeId}`);
    
    const finalPrompt = buildRecipePrompt(basePrompt, recipe);
    console.log(`  Generated Prompt: "${finalPrompt}"`);

    const started = Date.now();
    let imageUrl = "";
    
    if (isMock) {
      console.log("  [Mock] Sending generation request to flux-2-klein-9b...");
      await new Promise((resolve) => setTimeout(resolve, 800));
      imageUrl = `data:image/png;base64,mock_image_data_${recipeId}`;
    } else {
      console.log("  Sending generation request to flux-2-klein-9b (25 steps)...");
      const result = await generateAdminImage({
        prompt: finalPrompt,
        modelId: "flux-2-klein-9b",
        steps: 25,
        cfg: 3.5,
        scheduler: "FlowMatchEuler",
        aspectRatio: "1:1",
      });

      if (!result.ok) {
        console.error(`FAIL: Generation failed for ${recipeId} - ${result.error}`);
        process.exit(1);
      }
      imageUrl = result.imageUrl;
    }

    const elapsed = ((Date.now() - started) / 1000).toFixed(2);
    console.log(`  Generation completed in ${elapsed}s`);
    
    const outPath = path.join(collectionDir, `test_${recipeId}.png`);
    if (isMock) {
      // Copy base.png as mock result
      const basePngPath = path.join(collectionDir, "base.png");
      if (fs.existsSync(basePngPath)) {
        fs.copyFileSync(basePngPath, outPath);
        console.log(`  [Mock] Saved result to: ${outPath}`);
      } else {
        fs.writeFileSync(outPath, "mock image bytes");
        console.log(`  [Mock] Saved text placeholder to: ${outPath}`);
      }
    } else {
      console.log(`  Downloading generated image from: ${imageUrl}`);
      const download = await downloadImageBytes(imageUrl);
      if (!download.ok) {
        console.error(`FAIL: Failed to download image for ${recipeId} - ${download.error}`);
        process.exit(1);
      }
      fs.writeFileSync(outPath, download.body);
      console.log(`  Saved generated image to: ${outPath}`);
    }

    assert(fs.existsSync(outPath) && fs.statSync(outPath).size > 0, `Output file verified at ${outPath}`);
  }

  console.log("\nALL FLUX WORKFLOW CHECKS PASSED SUCCESSFULLY");
}

main().catch((err) => {
  console.error("Workflow execution crashed:", err);
  process.exit(1);
});
