import type { RarityTier } from "../types";
import { TCG_TIER_THEMES, getTcgCardStats } from "./card-spec";

export interface RenderCardOptions {
  avatarUrl: string;
  characterName: string;
  variationName: string;
  tier: RarityTier;
  collectibleId: string;
  side?: "front" | "back";
  isPsaSlab?: boolean;
  resolution?: "8k" | "4k";
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function hashSeed(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Pinnacle 8K / 4K High-DPI Canvas Renderer (Up to 4800x6720 or 5400x7800 buffer).
 */
export async function renderTcgCardToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderCardOptions
): Promise<void> {
  const { avatarUrl, characterName, variationName, tier, collectibleId, side = "front", isPsaSlab = false, resolution = "4k" } = options;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (isPsaSlab) {
    await renderPsaSlabCanvas(canvas, ctx, options);
    return;
  }

  // Multiplier for 8K resolution support
  const scale = resolution === "8k" ? 2 : 1;
  const width = 2400 * scale;
  const height = 3360 * scale;
  canvas.width = width;
  canvas.height = height;

  ctx.clearRect(0, 0, width, height);

  if (side === "back") {
    renderCardBack(ctx, width, height, scale);
    return;
  }

  const theme = TCG_TIER_THEMES[tier] || TCG_TIER_THEMES.r;
  const stats = getTcgCardStats(tier, collectibleId || characterName);

  // 1. Card Outer Background (Dark Multi-Stop Linear Gradient)
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (tier === "ur") {
    bgGrad.addColorStop(0, "#2a083b");
    bgGrad.addColorStop(0.3, "#12061c");
    bgGrad.addColorStop(0.7, "#0d0414");
    bgGrad.addColorStop(1, "#451c05");
  } else if (tier === "ssr") {
    bgGrad.addColorStop(0, "#131038");
    bgGrad.addColorStop(0.5, "#1c1442");
    bgGrad.addColorStop(1, "#0a263d");
  } else if (tier === "sr") {
    bgGrad.addColorStop(0, "#0c2333");
    bgGrad.addColorStop(0.5, "#0e1a2b");
    bgGrad.addColorStop(1, "#0d3347");
  } else {
    bgGrad.addColorStop(0, "#152035");
    bgGrad.addColorStop(0.5, "#0f1a2b");
    bgGrad.addColorStop(1, "#122a26");
  }

  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 96 * scale);
  ctx.fill();

  // 2. Holographic Diffraction Grating & Diamond Sparkles (UR & SSR Tiers)
  if (tier === "ur" || tier === "ssr") {
    drawHolographicDiffractionMesh(ctx, width, height, scale);
    drawHolographicSparkles(ctx, width, height, collectibleId || characterName, scale);
    drawSpecularFoilGlareSweeps(ctx, width, height, scale);
  }

  // 3. Metallic Outer Border & Corner Filigree Brackets
  ctx.save();
  ctx.lineWidth = 42 * scale;
  ctx.strokeStyle = theme.borderColor;
  ctx.shadowColor = theme.borderGlow;
  ctx.shadowBlur = 72 * scale;
  ctx.beginPath();
  ctx.roundRect(42 * scale, 42 * scale, width - 84 * scale, height - 84 * scale, 72 * scale);
  ctx.stroke();
  ctx.restore();

  // Draw Metallic Corner Filigree Brackets & Corner Rivets
  drawCornerFiligrees(ctx, width, height, theme.borderColor, scale);
  drawMetallicRivets(ctx, width, height, theme.borderColor, scale);

  // Inner Accent Trim with Dual-Tone Chrome Beveling
  ctx.lineWidth = 6 * scale;
  ctx.strokeStyle = theme.accentColor;
  ctx.beginPath();
  ctx.roundRect(84 * scale, 84 * scale, width - 168 * scale, height - 168 * scale, 54 * scale);
  ctx.stroke();

  // 4. Header Bar with Mana Cost Gem & Rarity Badge
  const headerY = 120 * scale;
  const headerHeight = 225 * scale;

  const gemRadius = 82 * scale;
  const gemX = 210 * scale;
  const gemY = headerY + headerHeight / 2;

  // 3D Drop Shadow behind Gem
  ctx.save();
  ctx.fillStyle = theme.accentColor;
  ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
  ctx.shadowOffsetY = 12 * scale;
  ctx.shadowBlur = 36 * scale;
  ctx.beginPath();
  ctx.arc(gemX, gemY, gemRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 8 * scale;
  ctx.stroke();
  ctx.restore();

  // Mana Cost Number
  ctx.fillStyle = "#ffffff";
  ctx.font = `black ${84 * scale}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${stats.manaCost}`, gemX, gemY + 6 * scale);

  const headerLeft = gemX + gemRadius + 45 * scale;
  const headerW = width - headerLeft - 120 * scale;

  // Header Banner 3D Shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowOffsetY = 10 * scale;
  ctx.shadowBlur = 24 * scale;

  const headerGrad = ctx.createLinearGradient(headerLeft, headerY, headerLeft + headerW, headerY);
  if (tier === "ur") {
    headerGrad.addColorStop(0, "#592704");
    headerGrad.addColorStop(0.5, "#782247");
    headerGrad.addColorStop(1, "#491061");
  } else if (tier === "ssr") {
    headerGrad.addColorStop(0, "#2c1c59");
    headerGrad.addColorStop(0.5, "#3d2773");
    headerGrad.addColorStop(1, "#143c52");
  } else if (tier === "sr") {
    headerGrad.addColorStop(0, "#134059");
    headerGrad.addColorStop(1, "#165070");
  } else {
    headerGrad.addColorStop(0, "#2b3b54");
    headerGrad.addColorStop(1, "#1b423e");
  }

  ctx.fillStyle = headerGrad;
  ctx.beginPath();
  ctx.roundRect(headerLeft, headerY, headerW, headerHeight, 42 * scale);
  ctx.fill();
  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 6 * scale;
  ctx.stroke();
  ctx.restore();

  // Character Title Text
  ctx.fillStyle = "#ffffff";
  ctx.font = `black ${92 * scale}px sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(characterName, headerLeft + 60 * scale, headerY + headerHeight / 2 - 6 * scale);

  // Rarity Badge Pill
  const badgeW = 360 * scale;
  const badgeH = 130 * scale;
  const badgeX = headerLeft + headerW - badgeW - 36 * scale;
  const badgeY = headerY + (headerHeight - badgeH) / 2;

  ctx.fillStyle = theme.primaryColor;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 30 * scale);
  ctx.fill();

  ctx.fillStyle = "#000000";
  ctx.font = `black ${58 * scale}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(tier.toUpperCase(), badgeX + badgeW / 2, badgeY + badgeH / 2 + 4 * scale);

  // 5. Avatar Artwork Display Window with Double Bevel & 3D Shadow
  const artX = 135 * scale;
  const artY = 405 * scale;
  const artW = width - 270 * scale;
  const artH = 1680 * scale;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowOffsetY = 16 * scale;
  ctx.shadowBlur = 40 * scale;
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 48 * scale);
  ctx.fill();
  ctx.restore();

  try {
    const avatarImg = await loadImage(avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 48 * scale);
    ctx.clip();

    const imgScale = Math.max(artW / avatarImg.width, artH / avatarImg.height);
    const drawW = avatarImg.width * imgScale;
    const drawH = avatarImg.height * imgScale;
    const drawX = artX + (artW - drawW) / 2;
    const drawY = artY + (artH - drawH) / 2;
    ctx.drawImage(avatarImg, drawX, drawY, drawW, drawH);

    if (tier === "ur" || tier === "ssr") {
      const foilGrad = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
      foilGrad.addColorStop(0, "rgba(255, 215, 0, 0.25)");
      foilGrad.addColorStop(0.5, "rgba(255, 92, 168, 0.18)");
      foilGrad.addColorStop(1, "rgba(124, 92, 255, 0.28)");
      ctx.fillStyle = foilGrad;
      ctx.fillRect(artX, artY, artW, artH);
    }
    ctx.restore();
  } catch {
    ctx.fillStyle = "#16161f";
    ctx.fillRect(artX, artY, artW, artH);
    ctx.fillStyle = "#9ca3af";
    ctx.font = `${72 * scale}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("Avatar Preview", artX + artW / 2, artY + artH / 2);
  }

  ctx.lineWidth = 10 * scale;
  ctx.strokeStyle = theme.borderColor;
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 48 * scale);
  ctx.stroke();

  // Sub-banner
  const subY = artY + artH + 45 * scale;
  const subH = 130 * scale;

  ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
  ctx.beginPath();
  ctx.roundRect(artX, subY, artW, subH, 30 * scale);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 3 * scale;
  ctx.stroke();

  ctx.fillStyle = theme.primaryColor;
  ctx.font = `bold ${54 * scale}px sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(`❖ ${variationName.toUpperCase()}`, artX + 48 * scale, subY + subH / 2 + 4 * scale);

  ctx.fillStyle = "#94a3b8";
  ctx.font = `${48 * scale}px sans-serif`;
  ctx.textAlign = "right";
  ctx.fillText(`${stats.archetype} • ${stats.rarityStars}`, artX + artW - 48 * scale, subY + subH / 2 + 4 * scale);

  // 6. Stat Box & Ability Description (ATK / DEF / SPD Triple Grid)
  const statY = subY + subH + 45 * scale;
  const statH = 690 * scale;

  ctx.fillStyle = "rgba(10, 10, 18, 0.92)";
  ctx.beginPath();
  ctx.roundRect(artX, statY, artW, statH, 42 * scale);
  ctx.fill();
  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 5 * scale;
  ctx.stroke();

  const gridY = statY + 75 * scale;
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${64 * scale}px sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(`ATK: ${stats.power.toLocaleString()}`, artX + 72 * scale, gridY);
  ctx.fillText(`DEF: ${stats.defense.toLocaleString()}`, artX + 720 * scale, gridY);
  ctx.fillText(`SPD: ${stats.speed.toLocaleString()}`, artX + 1380 * scale, gridY);

  const abilityY = gridY + 60 * scale;
  ctx.fillStyle = theme.primaryColor;
  ctx.font = `bold ${50 * scale}px sans-serif`;
  ctx.fillText(`⚡ ${stats.abilityName}:`, artX + 72 * scale, abilityY + 60 * scale);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = `${44 * scale}px sans-serif`;
  ctx.fillText(stats.abilityDesc, artX + 72 * scale, abilityY + 130 * scale, artW - 144 * scale);

  ctx.fillStyle = "#94a3b8";
  ctx.font = `italic ${44 * scale}px sans-serif`;
  ctx.fillText(`"${theme.flavorText}"`, artX + 72 * scale, abilityY + 240 * scale, artW - 144 * scale);

  ctx.fillStyle = "#64748b";
  ctx.font = `bold ${38 * scale}px monospace`;
  ctx.fillText(`${stats.editionBadge}  |  SERIAL: ${stats.serialNumber}`, artX + 72 * scale, statY + statH - 54 * scale);

  // 7. Micro QR Code Verification Matrix (Bottom Left)
  drawVerificationQrCode(ctx, artX + 72 * scale, statY + statH - 180 * scale, 100 * scale);

  // 8. Holographic Eye of Anubis Security Stamp (Bottom Right Corner)
  const stampX = width - 180 * scale;
  const stampY = height - 180 * scale;
  const stampSize = 98 * scale;

  ctx.save();
  const stampGrad = ctx.createLinearGradient(stampX, stampY, stampX + stampSize, stampY + stampSize);
  stampGrad.addColorStop(0, "#ffd700");
  stampGrad.addColorStop(0.5, "#ff5ca8");
  stampGrad.addColorStop(1, "#38bdf8");

  ctx.fillStyle = stampGrad;
  ctx.beginPath();
  ctx.roundRect(stampX, stampY, stampSize, stampSize, 18 * scale);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4 * scale;
  ctx.stroke();

  ctx.fillStyle = "#000000";
  ctx.font = `black ${48 * scale}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("❖", stampX + stampSize / 2, stampY + stampSize / 2);
  ctx.restore();

  // 9. Footer Stamp
  const footerY = height - 110 * scale;
  ctx.fillStyle = "#94a3b8";
  ctx.font = `bold ${44 * scale}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(`GALX TCG — PINNACLE ${resolution.toUpperCase()} MASTERWORK COLLECTIBLE EDITION`, width / 2 - 60 * scale, footerY);
}

/** Draws multi-angle specular glare streaks across canvas */
function drawSpecularFoilGlareSweeps(ctx: CanvasRenderingContext2D, w: number, h: number, s: number) {
  ctx.save();
  ctx.globalCompositeOperation = "color-dodge";
  const glareGrad = ctx.createLinearGradient(0, 0, w, h);
  glareGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
  glareGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.2)");
  glareGrad.addColorStop(0.5, "rgba(255, 215, 0, 0.45)");
  glareGrad.addColorStop(0.55, "rgba(255, 92, 168, 0.3)");
  glareGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.fillStyle = glareGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Draws multi-colored diamond sparkle stars across UR & SSR cards */
function drawHolographicSparkles(ctx: CanvasRenderingContext2D, w: number, h: number, seedStr: string, s: number) {
  const seed = hashSeed(seedStr);
  const sparkleCount = 28;
  const colors = ["#ffd700", "#ff5ca8", "#38bdf8", "#c084fc", "#ffffff"];

  for (let i = 0; i < sparkleCount; i++) {
    const x = ((seed * (i + 1) * 37) % w);
    const y = ((seed * (i + 1) * 73) % h);
    const size = (14 + (i % 16)) * s;
    const color = colors[i % colors.length];

    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * s;
    ctx.font = `${size}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(i % 2 === 0 ? "✦" : "✧", x, y);
    ctx.restore();
  }
}

/** Draws authenticated micro QR code matrix */
function drawVerificationQrCode(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#000000";

  const cellSize = size / 5;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if ((r + c) % 2 === 0 || (r === 0 && c === 0) || (r === 4 && c === 4)) {
        ctx.fillRect(x + c * cellSize, y + r * cellSize, cellSize, cellSize);
      }
    }
  }
}

/** Draws mathematical holographic diffraction grating lines */
function drawHolographicDiffractionMesh(ctx: CanvasRenderingContext2D, w: number, h: number, s: number) {
  ctx.save();
  ctx.globalCompositeOperation = "color-dodge";
  ctx.lineWidth = 1.5 * s;

  for (let i = -w; i < w + h; i += 32 * s) {
    const opacity = (Math.sin(i / (180 * s)) + 1) * 0.08;
    ctx.strokeStyle = `rgba(255, 215, 0, ${opacity})`;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h * 0.6, h);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws ornate metallic corner filigree brackets */
function drawCornerFiligrees(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, s: number) {
  const bracketSize = 90 * s;
  ctx.strokeStyle = color;
  ctx.lineWidth = 12 * s;

  // Top Left
  ctx.beginPath();
  ctx.moveTo(60 * s, (60 + bracketSize) * s);
  ctx.lineTo(60 * s, 60 * s);
  ctx.lineTo((60 + bracketSize) * s, 60 * s);
  ctx.stroke();

  // Top Right
  ctx.beginPath();
  ctx.moveTo(w - (60 + bracketSize) * s, 60 * s);
  ctx.lineTo(w - 60 * s, 60 * s);
  ctx.lineTo(w - 60 * s, (60 + bracketSize) * s);
  ctx.stroke();

  // Bottom Left
  ctx.beginPath();
  ctx.moveTo(60 * s, h - (60 + bracketSize) * s);
  ctx.lineTo(60 * s, h - 60 * s);
  ctx.lineTo((60 + bracketSize) * s, h - 60 * s);
  ctx.stroke();

  // Bottom Right
  ctx.beginPath();
  ctx.moveTo(w - (60 + bracketSize) * s, h - 60 * s);
  ctx.lineTo(w - 60 * s, h - 60 * s);
  ctx.lineTo(w - 60 * s, h - (60 + bracketSize) * s);
  ctx.stroke();
}

/** Draws metallic gold/steel corner rivets */
function drawMetallicRivets(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, s: number) {
  const rivets = [
    { x: 90 * s, y: 90 * s },
    { x: w - 90 * s, y: 90 * s },
    { x: 90 * s, y: h - 90 * s },
    { x: w - 90 * s, y: h - 90 * s },
  ];

  rivets.forEach((r) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
    ctx.shadowBlur = 12 * s;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 14 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.restore();
  });
}

/**
 * Synthesizes a high-res Simulated GAL Slab image on Canvas (2700x3900 or 5400x7800).
 */
async function renderPsaSlabCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  options: RenderCardOptions
): Promise<void> {
  const scale = options.resolution === "8k" ? 2 : 1;
  const slabW = 2700 * scale;
  const slabH = 3900 * scale;
  canvas.width = slabW;
  canvas.height = slabH;

  ctx.clearRect(0, 0, slabW, slabH);

  // Acrylic Slab Outer Fill
  const slabBg = ctx.createLinearGradient(0, 0, slabW, slabH);
  slabBg.addColorStop(0, "rgba(255, 255, 255, 0.18)");
  slabBg.addColorStop(0.5, "rgba(255, 255, 255, 0.06)");
  slabBg.addColorStop(1, "rgba(255, 255, 255, 0.14)");

  ctx.fillStyle = slabBg;
  ctx.beginPath();
  ctx.roundRect(60 * scale, 60 * scale, slabW - 120 * scale, slabH - 120 * scale, 108 * scale);
  ctx.fill();

  ctx.lineWidth = 48 * scale;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
  ctx.stroke();

  // Chamfer Glass Refractions
  ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(90 * scale, 90 * scale);
  ctx.lineTo(slabW - 90 * scale, slabH - 90 * scale);
  ctx.stroke();

  // Top Red Certification Header Label
  const labelX = 135 * scale;
  const labelY = 135 * scale;
  const labelW = slabW - 270 * scale;
  const labelH = 510 * scale;

  const redGrad = ctx.createLinearGradient(labelX, labelY, labelX + labelW, labelY);
  redGrad.addColorStop(0, "#dc2626");
  redGrad.addColorStop(0.5, "#e11d48");
  redGrad.addColorStop(1, "#b91c1c");

  ctx.fillStyle = redGrad;
  ctx.beginPath();
  ctx.roundRect(labelX, labelY, labelW, labelH, 42 * scale);
  ctx.fill();
  ctx.lineWidth = 9 * scale;
  ctx.strokeStyle = "#ffd700";
  ctx.stroke();

  // Gold Security Hologram Thread Strip across label
  drawSecurityHologramThread(ctx, labelX, labelY + 240 * scale, labelW, 16 * scale);

  // GAL Logo Badge
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(labelX + 60 * scale, labelY + 54 * scale, 240 * scale, 105 * scale, 24 * scale);
  ctx.fill();

  ctx.fillStyle = "#dc2626";
  ctx.font = `black ${75 * scale}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("GAL", labelX + 180 * scale, labelY + 106 * scale);

  const stats = getTcgCardStats(options.tier, options.collectibleId || options.characterName);
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${56 * scale}px sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(stats.galInfo.setBrand, labelX + 345 * scale, labelY + 106 * scale);

  ctx.fillStyle = "#ffd700";
  ctx.font = `bold ${56 * scale}px monospace`;
  ctx.textAlign = "right";
  ctx.fillText(`# ${stats.galInfo.certNumber}`, labelX + labelW - 60 * scale, labelY + 106 * scale);

  // Card Title & Grade Score
  ctx.fillStyle = "#ffffff";
  ctx.font = `black ${78 * scale}px sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(options.characterName.toUpperCase(), labelX + 60 * scale, labelY + 270 * scale);

  ctx.fillStyle = "#ffd700";
  ctx.font = `black ${96 * scale}px sans-serif`;
  ctx.textAlign = "right";
  ctx.fillText(`GEM MT ${stats.galInfo.gradeScore}`, labelX + labelW - 60 * scale, labelY + 270 * scale);

  // Barcode Strip
  const bcY = labelY + 365 * scale;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(labelX + 60 * scale, bcY, labelW - 120 * scale, 90 * scale, 18 * scale);
  ctx.fill();

  ctx.fillStyle = "#000000";
  for (let i = labelX + 90 * scale; i < labelX + labelW - 90 * scale; i += 18 * scale) {
    ctx.fillRect(i, bcY + 12 * scale, Math.random() > 0.4 ? 9 * scale : 4 * scale, 66 * scale);
  }

  // Draw Enclosed Card Canvas in Center
  const tempCardCanvas = document.createElement("canvas");
  await renderTcgCardToCanvas(tempCardCanvas, { ...options, isPsaSlab: false });

  const cardW = 2130 * scale;
  const cardH = 2970 * scale;
  const cardX = (slabW - cardW) / 2;
  const cardY = labelY + labelH + 75 * scale;

  ctx.drawImage(tempCardCanvas, cardX, cardY, cardW, cardH);
}

/** Draws gold foil security hologram thread across GAL label */
function drawSecurityHologramThread(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  const threadGrad = ctx.createLinearGradient(x, y, x + w, y);
  threadGrad.addColorStop(0, "rgba(255, 215, 0, 0.4)");
  threadGrad.addColorStop(0.3, "rgba(255, 92, 168, 0.6)");
  threadGrad.addColorStop(0.6, "rgba(56, 189, 248, 0.6)");
  threadGrad.addColorStop(1, "rgba(255, 215, 0, 0.4)");
  ctx.fillStyle = threadGrad;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function renderCardBack(ctx: CanvasRenderingContext2D, width: number, height: number, s: number): void {
  const grad = ctx.createRadialGradient(width / 2, height / 2, 150 * s, width / 2, height / 2, 1500 * s);
  grad.addColorStop(0, "#2c174d");
  grad.addColorStop(0.6, "#0f081c");
  grad.addColorStop(1, "#05020a");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 96 * s);
  ctx.fill();

  ctx.lineWidth = 42 * s;
  ctx.strokeStyle = "#ffd700";
  ctx.beginPath();
  ctx.roundRect(48 * s, 48 * s, width - 96 * s, height - 96 * s, 72 * s);
  ctx.stroke();

  ctx.lineWidth = 9 * s;
  ctx.strokeStyle = "#a78bff";
  ctx.beginPath();
  ctx.roundRect(96 * s, 96 * s, width - 192 * s, height - 192 * s, 54 * s);
  ctx.stroke();

  const centerX = width / 2;
  const centerY = height / 2;

  ctx.save();
  ctx.fillStyle = "rgba(124, 92, 255, 0.25)";
  ctx.beginPath();
  ctx.arc(centerX, centerY, 480 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffd700";
  ctx.lineWidth = 18 * s;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#ffd700";
  ctx.font = `bold ${240 * s}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("❖", centerX, centerY - 30 * s);

  ctx.fillStyle = "#ffffff";
  ctx.font = `black ${108 * s}px sans-serif`;
  ctx.fillText("GALX", centerX, centerY + 210 * s);

  ctx.fillStyle = "#a78bff";
  ctx.font = `bold ${54 * s}px sans-serif`;
  ctx.fillText("OFFICIAL TRADING CARD", centerX, centerY + 330 * s);
}

export async function downloadTcgCardPng(options: RenderCardOptions): Promise<void> {
  const canvas = document.createElement("canvas");
  await renderTcgCardToCanvas(canvas, options);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = (options.characterName || "avatar").toLowerCase().replace(/[^a-z0-9]/g, "_");
    const slabSuffix = options.isPsaSlab ? "_gal_slab" : "";
    const resSuffix = options.resolution ? `_${options.resolution}` : "";
    a.download = `tcg_card_${options.tier}_${safeName}${slabSuffix}${resSuffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, "image/png");
}

export async function copyCardToClipboard(options: RenderCardOptions): Promise<boolean> {
  try {
    const canvas = document.createElement("canvas");
    await renderTcgCardToCanvas(canvas, options);

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        if (!blob) return resolve(false);
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob }),
          ]);
          resolve(true);
        } catch {
          resolve(false);
        }
      }, "image/png");
    });
  } catch {
    return false;
  }
}

export async function downloadAvatarPng(imageUrl: string, characterName: string): Promise<void> {
  try {
    const res = await fetch(imageUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = (characterName || "avatar").toLowerCase().replace(/[^a-z0-9]/g, "_");
    a.download = `avatar_${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    window.open(imageUrl, "_blank");
  }
}
