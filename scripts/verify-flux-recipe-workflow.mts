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
    parts.push(sentence(`Facial expression showing ${recipe.facial_expression.description}`));
  }
  if (recipe.costume_visible_region_only?.description) {
    parts.push(sentence(`Wearing costume: ${recipe.costume_visible_region_only.description}`));
  }
  if (recipe.accessories) {
    const accs: string[] = [];
    const a = recipe.accessories;
    if (a.primary) accs.push(`primary ${a.primary}`);
    if (a.secondary) accs.push(`secondary ${a.secondary}`);
    if (a.micro_details) accs.push(`micro details of ${a.micro_details}`);
    if (a.material_notes) accs.push(`materials: ${a.material_notes}`);
    if (accs.length > 0) {
      parts.push(sentence(`Accessories include ${accs.join(", ")}`));
    }
  }
  if (recipe.vfx_sfx?.description) {
    parts.push(sentence(`Visual effects: ${recipe.vfx_sfx.description}`));
  }
  if (recipe.additional_elements?.description) {
    parts.push(sentence(`Additional elements include ${recipe.additional_elements.description}`));
  }
  if (recipe.background?.description) {
    parts.push(sentence(`Background featuring ${recipe.background.description}`));
  }

  return parts.filter(Boolean).join(" ");
}

async function main() {
  console.log("Initializing 2-Stage Pipeline (Base: Gemini 2.5 Flash → Edit: Klein flux-2-klein-9b)...");
  console.log(`  recipes file: ${recipesPath}`);
  console.log(`  mode: ${isMock ? "MOCK" : "LIVE"}`);

  assert(fs.existsSync(recipesPath), "recipes.json exists");
  const data = JSON.parse(fs.readFileSync(recipesPath, "utf8"));
  const basePrompt = data.basePrompt;
  assert(typeof basePrompt === "string" && basePrompt.length > 0, "basePrompt is a valid string");
  
  const styleEdits = data.styleEdits || [];
  assert(styleEdits.length > 0, "has styleEdits");

  const { handleAvatar } = await import("../src/lib/generation/openrouter.ts");
  const { downloadImageBytes } = await import("../src/lib/generation/admin-generation.ts");

  console.log("\n--- Stage 1: Base Character Generation (google/gemini-2.5-flash-image) ---");
  console.log(`  Base Prompt: "${basePrompt}"`);
  
  let baseReferenceImage: string | null = null;
  if (!isMock) {
    console.log("  Generating base portrait with google/gemini-2.5-flash-image...");
    const baseResult = await handleAvatar({
      action: "generate",
      prompt: basePrompt,
      model: "google/gemini-2.5-flash-image",
      generationMode: "text_to_image",
    });
    if (!baseResult.ok) {
      console.error(`FAIL: Base generation failed: ${baseResult.error}`);
      process.exit(1);
    }
    baseReferenceImage = baseResult.imageUrl;
    console.log(`  Base portrait generated: ${baseReferenceImage.slice(0, 80)}...`);
  }

  console.log("\n--- Stage 2: Recipe Edit Pipeline (flux-2-klein-9b) ---");
  for (const edit of styleEdits) {
    const recipeId = edit.id;
    const recipe = edit.recipe;
    console.log(`\nProcessing style edit: ${recipeId}`);
    
    const finalPrompt = buildRecipePrompt(basePrompt, recipe);
    console.log(`  Generated Edit Prompt: "${finalPrompt}"`);

    const started = Date.now();
    let imageUrl = "";
    
    if (isMock) {
      console.log("  [Mock] Sending edit generation request to flux-2-klein-9b...");
      await new Promise((resolve) => setTimeout(resolve, 600));
      imageUrl = `data:image/png;base64,mock_image_data_${recipeId}`;
    } else {
      console.log("  Sending edit generation request to flux-2-klein-9b...");
      let result = await handleAvatar({
        action: "generate",
        prompt: finalPrompt,
        model: "flux-2-klein-9b",
        referenceImage: baseReferenceImage,
        generationMode: baseReferenceImage ? "image_to_image" : "text_to_image",
      });

      if (!result.ok) {
        console.warn(`  Warning: Edit generation initial attempt failed (${result.error}), retrying...`);
        await new Promise((r) => setTimeout(r, 2000));
        result = await handleAvatar({
          action: "generate",
          prompt: finalPrompt,
          model: "flux-2-klein-9b",
          referenceImage: baseReferenceImage,
          generationMode: baseReferenceImage ? "image_to_image" : "text_to_image",
        });
      }

      if (!result.ok) {
        console.error(`FAIL: Edit generation failed for ${recipeId} - ${result.error}`);
        process.exit(1);
      }
      imageUrl = result.imageUrl;
    }

    const elapsed = ((Date.now() - started) / 1000).toFixed(2);
    console.log(`  Edit generation completed in ${elapsed}s`);
    
    const outPath = path.join(collectionDir, `test_${recipeId}.png`);
    if (isMock) {
      const isSamurai = recipeId.includes("samurai");
      const bg = isSamurai ? "#2c140e" : "#0a1128";
      const accent = isSamurai ? "#ff6b35" : "#00f0ff";
      const title = recipeId.replace(/^pfp_/, "").replace(/_/g, " ").toUpperCase();
      const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="${bg}"/>
  <circle cx="256" cy="200" r="110" fill="${accent}" opacity="0.25"/>
  <circle cx="256" cy="200" r="70" stroke="${accent}" stroke-width="6" fill="none"/>
  <text x="256" y="380" font-family="sans-serif" font-size="24" font-weight="bold" fill="#ffffff" text-anchor="middle">${title}</text>
  <text x="256" y="415" font-family="sans-serif" font-size="14" fill="${accent}" text-anchor="middle">KLEIN EDIT STAGE</text>
</svg>`;
      fs.writeFileSync(outPath.replace(/\.png$/, ".svg"), svg);
      fs.writeFileSync(outPath, Buffer.from(svg));
      console.log(`  [Mock] Saved recipe edit image to: ${outPath}`);
    } else {
      console.log(`  Downloading generated edit image...`);
      const download = await downloadImageBytes(imageUrl);
      if (!download.ok) {
        console.error(`FAIL: Failed to download image for ${recipeId} - ${download.error}`);
        process.exit(1);
      }
      fs.writeFileSync(outPath, download.body);
      console.log(`  Saved generated edit image to: ${outPath}`);
    }

    assert(fs.existsSync(outPath) && fs.statSync(outPath).size > 0, `Output file verified at ${outPath}`);
  }

  console.log("\nALL 2-STAGE PIPELINE CHECKS PASSED SUCCESSFULLY (Base: Gemini 2.5 Flash → Edit: Klein)");
}

main().catch((err) => {
  console.error("Workflow execution crashed:", err);
  process.exit(1);
});
