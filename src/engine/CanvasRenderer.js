import { getHurtbox } from "../combat/Hurtbox.js";
import { getActiveAttackHitbox } from "../combat/Hitbox.js";
import { ROUND_PHASES } from "../combat/RoundController.js";

const COLORS = { background:"#090909", grid:"#202020", floor:"#55515a", accent:"#d7d0df", player:"#d9d4e2", opponent:"#8d8798", text:"#aaa4b2" };
const HITBOX_COLORS = Object.freeze({
  high: Object.freeze({ fill: "rgba(255, 155, 155, .16)", stroke: "#ff9b9b" }),
  mid: Object.freeze({ fill: "rgba(255, 224, 150, .16)", stroke: "#ffe096" }),
  low: Object.freeze({ fill: "rgba(145, 201, 255, .16)", stroke: "#91c9ff" })
});
export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas; this.context = canvas.getContext("2d", { alpha:false });
    if (!this.context) throw new Error("Canvas 2D context is unavailable.");
    this.width = 960; this.height = 540; this.pixelRatio = 1; this.resizeObserver = null;
    this.showHitboxes = false;
    this.spriteSheetImages = new Map();
    this.resize = this.resize.bind(this);
  }
  attach() {
    this.resize();
    if ("ResizeObserver" in window) { this.resizeObserver = new ResizeObserver(this.resize); this.resizeObserver.observe(this.canvas); }
    else window.addEventListener("resize", this.resize);
  }
  detach() { this.resizeObserver?.disconnect(); window.removeEventListener("resize", this.resize); }
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width); this.height = Math.max(1, rect.height);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.pixelRatio);
    this.canvas.height = Math.round(this.height * this.pixelRatio);
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }
  render(arena, alpha = 0, paused = false, onlineView = null) {
    const ctx = this.context, width = this.width, height = this.height;
    const scale = Math.min(width / arena.width, height / arena.height);
    const offsetX = (width - arena.width * scale) / 2, offsetY = (height - arena.height * scale) / 2;
    ctx.fillStyle = COLORS.background; ctx.fillRect(0, 0, width, height);
    ctx.save(); ctx.translate(offsetX, offsetY); ctx.scale(scale, scale);
    const cameraX = (arena.previousCameraX ?? arena.cameraX ?? 0) +
      ((arena.cameraX ?? 0) - (arena.previousCameraX ?? arena.cameraX ?? 0)) * alpha;
    const shake = arena.combatEffects?.getShakeOffset?.() ?? { x: 0, y: 0 };
    ctx.save(); ctx.translate(shake.x, shake.y); ctx.translate(-cameraX, 0);
    if (arena.trainingMode) this.drawTrainingRoom(ctx, arena);
    else this.drawBackdrop(ctx, arena);
    this.drawFighter(ctx, arena.player, COLORS.player, alpha);
    this.drawFighter(ctx, arena.opponent, COLORS.opponent, alpha);
    this.drawProjectiles(ctx, arena);
    this.drawCombatEffects(ctx, arena.combatEffects);
    this.drawCombatBoxes(ctx, arena);
    ctx.restore();
    this.drawHud(ctx, arena, onlineView);
    this.drawOnlineHud(ctx, arena, onlineView);
    this.drawComboCounter(ctx, arena, onlineView);
    this.drawInputBuffer(ctx, arena, onlineView);
    this.drawCommandFeedback(ctx, arena);
    this.drawRoundOverlay(ctx, arena, onlineView);
    if (paused && !onlineView) {
      ctx.fillStyle = "rgba(0,0,0,.68)"; ctx.fillRect(0,0,arena.width,arena.height);
      ctx.fillStyle = COLORS.accent; ctx.textAlign = "center"; ctx.font = "bold 34px monospace";
      ctx.fillText("PAUSED", arena.width/2, arena.height/2);
    }
    ctx.restore();
  }
  drawBackdrop(ctx, arena) {
    const worldWidth=arena.worldWidth ?? arena.width;
    const horizon=arena.floorY;

    // A compact neon-city skyline, drawn in world space so it scrolls with the
    // stage while the fighters and screen-space HUD keep their existing layers.
    const sky=ctx.createLinearGradient(0,0,0,horizon);
    sky.addColorStop(0,"#090a16");
    sky.addColorStop(0.62,"#171226");
    sky.addColorStop(1,"#302039");
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,worldWidth,horizon);

    const moon=ctx.createRadialGradient(worldWidth/2,150,8,worldWidth/2,150,150);
    moon.addColorStop(0,"rgba(142,117,190,.22)");
    moon.addColorStop(1,"rgba(142,117,190,0)");
    ctx.fillStyle=moon;
    ctx.fillRect(worldWidth/2-150,0,300,horizon);

    for(let i=0;i<34;i++){
      const x=(i*137+41)%worldWidth;
      const y=24+(i*53)%205;
      ctx.fillStyle=i%4===0 ? "rgba(255,210,235,.72)" : "rgba(181,177,220,.45)";
      ctx.fillRect(x,y,i%5===0?3:2,2);
    }

    for(let i=0;i<16;i++){
      const x=i*128-12;
      const width=108+(i%3)*12;
      const buildingHeight=104+((i*47)%128);
      const top=horizon-buildingHeight-14;
      ctx.fillStyle=i%2===0 ? "#11121f" : "#171526";
      ctx.fillRect(x,top,width,buildingHeight+14);
      ctx.fillStyle="#29233a";
      ctx.fillRect(x,top,width,5);
      ctx.fillStyle="rgba(11,10,20,.8)";
      ctx.fillRect(x+8,top+10,width-16,buildingHeight-8);

      const columns=Math.floor((width-24)/15);
      const rows=Math.floor((buildingHeight-24)/18);
      for(let row=0;row<rows;row++){
        for(let column=0;column<columns;column++){
          const lit=(i*11+row*7+column*3)%6===0;
          ctx.fillStyle=lit
            ? (i%3===0 ? "rgba(255,166,205,.72)" : "rgba(131,177,255,.62)")
            : "rgba(67,65,91,.42)";
          ctx.fillRect(x+13+column*15,top+16+row*18,6,8);
        }
      }

      if(i%4===1){
        const signX=x+width-28;
        const signY=top+28;
        ctx.save();
        ctx.shadowColor="#bd72d6";
        ctx.shadowBlur=12;
        ctx.fillStyle="rgba(43,24,58,.9)";
        ctx.fillRect(signX,signY,18,58);
        ctx.strokeStyle="#bb81d4";
        ctx.lineWidth=2;
        ctx.strokeRect(signX,signY,18,58);
        ctx.fillStyle="#e7c9f0";
        ctx.font="bold 8px monospace";
        ctx.textAlign="center";
        ctx.fillText("B",signX+9,signY+22);
        ctx.fillText("T",signX+9,signY+34);
        ctx.fillText("A",signX+9,signY+46);
        ctx.restore();
      }
    }

    // The lower skyline creates a second depth plane behind the playfield.
    for(let i=0;i<24;i++){
      const x=i*84-10;
      const h=48+((i*29)%64);
      ctx.fillStyle=i%2===0 ? "#201b31" : "#241d34";
      ctx.fillRect(x,horizon-h-4,76,h+4);
      ctx.fillStyle="rgba(138,117,168,.22)";
      ctx.fillRect(x,horizon-h-4,76,3);
      for(let w=0;w<3;w++){
        if((i+w)%3===0){
          ctx.fillStyle="rgba(242,166,206,.38)";
          ctx.fillRect(x+12+w*19,horizon-h+12,6,10);
        }
      }
    }

    const floor=ctx.createLinearGradient(0,horizon,0,arena.height);
    floor.addColorStop(0,"#292331");
    floor.addColorStop(0.18,"#17151f");
    floor.addColorStop(1,"#09090d");
    ctx.fillStyle=floor;
    ctx.fillRect(0,horizon,worldWidth,arena.height-horizon);

    ctx.strokeStyle="rgba(112,101,139,.22)";
    ctx.lineWidth=1;
    for(let x=0;x<=worldWidth;x+=64){
      ctx.beginPath();
      ctx.moveTo(x,horizon+2);
      ctx.lineTo(x,arena.height);
      ctx.stroke();
    }
    for(let y=horizon+28;y<arena.height;y+=28){
      ctx.beginPath();
      ctx.moveTo(0,y);
      ctx.lineTo(worldWidth,y);
      ctx.stroke();
    }

    ctx.save();
    ctx.shadowColor="#d07de2";
    ctx.shadowBlur=13;
    ctx.strokeStyle="#8b6a9d";
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(0,horizon);
    ctx.lineTo(worldWidth,horizon);
    ctx.stroke();
    ctx.restore();

    // Center-line and stage edges are deliberately subtle gameplay landmarks.
    ctx.fillStyle="rgba(195,146,218,.18)";
    ctx.fillRect(worldWidth/2-1,horizon-78,2,78);
    ctx.fillStyle="#5d4869";
    ctx.fillRect(0,horizon+6,worldWidth,3);
    ctx.fillStyle="#6a536f";
    ctx.fillRect(0,0,4,horizon);
    ctx.fillRect(worldWidth-4,0,4,horizon);
    ctx.fillStyle="rgba(199,144,219,.55)";
    ctx.fillRect(0,horizon,8,arena.height-horizon);
    ctx.fillRect(worldWidth-8,horizon,8,arena.height-horizon);
  }
  /**
   * Training stage: an empty teal padded room with a lit ceiling and a tiled
   * floor. Cosmetic only, deterministic, drawn in world space like the city.
   */
  drawTrainingRoom(ctx, arena) {
    const worldWidth = arena.worldWidth ?? arena.width;
    const horizon = arena.floorY;
    const height = arena.height;
    const ceilingH = 62;
    const noise = (a, b) => ((Math.imul(a * 73856093 ^ b * 19349663, 2654435761) >>> 0) % 1000) / 1000;

    // Back wall: padded teal panels with seams and rivets.
    const wall = ctx.createLinearGradient(0, ceilingH, 0, horizon);
    wall.addColorStop(0, "#0f5f78");
    wall.addColorStop(1, "#1a86a6");
    ctx.fillStyle = wall;
    ctx.fillRect(0, ceilingH, worldWidth, horizon - ceilingH);
    const panel = 48;
    for (let row = 0, y = ceilingH; y < horizon; row += 1, y += panel) {
      for (let col = 0; col * panel < worldWidth; col += 1) {
        const x = col * panel;
        const shade = noise(col, row);
        ctx.fillStyle = `rgba(${shade > 0.5 ? "120,220,240" : "0,30,50"},${0.05 + shade * 0.08})`;
        ctx.fillRect(x + 2, y + 2, panel - 4, Math.min(panel, horizon - y) - 4);
        ctx.fillStyle = "rgba(2,22,36,.85)";
        ctx.fillRect(x, y, panel, 2);
        ctx.fillRect(x, y, 2, panel);
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Soft sheen so the padding reads as glossy rather than flat.
    const sheen = ctx.createLinearGradient(0, 0, worldWidth, 0);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, "rgba(190,240,255,.10)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, ceilingH, worldWidth, horizon - ceilingH);

    // Centre pillar, like the dividing column in the reference room.
    const pillarW = 44;
    ctx.fillStyle = "#3d4a52";
    ctx.fillRect(worldWidth / 2 - pillarW / 2, ceilingH, pillarW, horizon - ceilingH);
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fillRect(worldWidth / 2 - pillarW / 2, ceilingH, 4, horizon - ceilingH);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(worldWidth / 2 + pillarW / 2 - 5, ceilingH, 5, horizon - ceilingH);

    // Ceiling: grid of bright light panels.
    // Kept dim so the screen-space HUD stays readable on top of it.
    ctx.fillStyle = "#2a4654";
    ctx.fillRect(0, 0, worldWidth, ceilingH);
    ctx.fillStyle = "rgba(190,230,245,.22)";
    for (let x = 0; x < worldWidth; x += 96) ctx.fillRect(x + 6, 6, 84, ceilingH - 16);
    ctx.fillStyle = "#14202a";
    for (let x = 0; x < worldWidth; x += 96) ctx.fillRect(x, 0, 4, ceilingH);
    for (let y = 18; y < ceilingH; y += 22) ctx.fillRect(0, y, worldWidth, 3);
    ctx.fillStyle = "#1b2630";
    ctx.fillRect(0, ceilingH - 4, worldWidth, 4);
    const glow = ctx.createLinearGradient(0, ceilingH, 0, ceilingH + 70);
    glow.addColorStop(0, "rgba(220,250,255,.28)");
    glow.addColorStop(1, "rgba(220,250,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, ceilingH, worldWidth, 70);

    // Floor: perspective tiles converging on a vanishing point behind the wall.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, worldWidth, height - horizon);
    ctx.clip();
    const vx = worldWidth / 2;
    const vy = horizon - 260;
    const scaleAt = (y) => (y - vy) / (height - vy);
    const colW = 80;
    const rows = 7;
    const rowY = (r) => horizon + (height - horizon) * Math.pow(r / rows, 1.6);
    const span = Math.ceil(vx / colW) + 3;
    for (let r = 0; r < rows; r += 1) {
      const y0 = rowY(r), y1 = rowY(r + 1);
      for (let c = -span; c < span; c += 1) {
        const xb = vx + c * colW;
        const xb2 = xb + colW;
        const x0 = vx + (xb - vx) * scaleAt(y0), x0b = vx + (xb2 - vx) * scaleAt(y0);
        const x1 = vx + (xb - vx) * scaleAt(y1), x1b = vx + (xb2 - vx) * scaleAt(y1);
        const light = (c + r) & 1;
        const v = noise(c + 40, r) * 14;
        const haze = 1 - r / rows;
        ctx.fillStyle = light
          ? `rgb(${190 + v - haze * 40},${205 + v - haze * 30},${218 + v - haze * 10})`
          : `rgb(${150 + v - haze * 40},${176 + v - haze * 30},${200 + v - haze * 10})`;
        ctx.beginPath();
        ctx.moveTo(x0, y0); ctx.lineTo(x0b, y0); ctx.lineTo(x1b, y1); ctx.lineTo(x1, y1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(30,50,70,.55)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    // Brushed-metal centre seam.
    ctx.strokeStyle = "rgba(235,245,250,.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(vx, horizon);
    ctx.lineTo(vx, height);
    ctx.stroke();
    ctx.restore();

    // Amber baseboard where wall meets floor.
    ctx.save();
    ctx.shadowColor = "#f0b020";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#e0a31c";
    ctx.fillRect(0, horizon - 3, worldWidth, 4);
    ctx.restore();

    // Stage edges stay visible as gameplay landmarks.
    ctx.fillStyle = "rgba(10,30,45,.85)";
    ctx.fillRect(0, 0, 4, height);
    ctx.fillRect(worldWidth - 4, 0, 4, height);
  }
  drawFighter(ctx, fighter, color, alpha) {
    const x = fighter.previousX + (fighter.x-fighter.previousX)*alpha;
    const y = fighter.previousY + (fighter.y-fighter.previousY)*alpha;
    const fighterScale = 3;
    const bodyWidth = 42, bodyHeight = fighter.crouching ? 48 : 76, top = -bodyHeight;
    ctx.save();
    ctx.fillStyle = "#3b3542";
    ctx.fillRect(x-(bodyWidth* fighterScale+10)/2,y-8,bodyWidth*fighterScale+10,8);

    if (!this.drawSprite(ctx, fighter, x, y)) {
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(fighterScale,fighterScale);
      ctx.fillStyle = color;
      ctx.fillRect(-bodyWidth/2,top+18,bodyWidth,bodyHeight-18);
      ctx.fillRect(-17,top,34,27);
      ctx.fillStyle = "#090909";
      ctx.fillRect(fighter.facing*7,top+10,5,5);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x,y);
    ctx.scale(fighterScale,fighterScale);
    if (fighter.state?.action === "guard") {
      ctx.strokeStyle = "#8ecbff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fighter.facing * 24, top + 43, 27, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    }
    if (fighter.state?.action === "attack" && fighter.actionData?.phase === "active") {
      ctx.strokeStyle = "#f0e7ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fighter.facing * 14, top + 44);
      ctx.quadraticCurveTo(fighter.facing * 34, top + 20, fighter.facing * 54, top + 42);
      ctx.stroke();
    }
    ctx.restore();
    // Close the outer save so camera transforms cannot leak into the HUD.
    ctx.restore();
  }

  drawSprite(ctx, fighter, x, y) {
    const sheet = fighter.character?.spriteSheet;
    if (!sheet?.src || typeof Image === "undefined") return false;

    let entry = this.spriteSheetImages.get(sheet.src);
    if (!entry) {
      const image = new Image();
      entry = { image, ready: false, failed: false };
      image.onload = () => { entry.ready = true; };
      image.onerror = () => { entry.failed = true; };
      this.spriteSheetImages.set(sheet.src, entry);
      image.src = sheet.src;
    }
    if (!entry.ready || entry.failed) return false;

    const frameWidth = sheet.frameWidth;
    const frameHeight = sheet.frameHeight;
    const columns = sheet.columns;
    if (![frameWidth, frameHeight, columns].every(Number.isInteger) ||
        frameWidth <= 0 || frameHeight <= 0 || columns <= 0) return false;

    const frame = fighter.animation?.spriteFrame ?? 0;
    if (!Number.isInteger(frame) || frame < 0) return false;
    const sourceX = (frame % columns) * frameWidth;
    const sourceY = Math.floor(frame / columns) * frameHeight;
    if (sourceX + frameWidth > entry.image.naturalWidth ||
        sourceY + frameHeight > entry.image.naturalHeight) return false;

    const scale = Number.isFinite(sheet.scale) && sheet.scale > 0 ? sheet.scale : 3;
    const pivotX = Number.isFinite(sheet.pivotX) ? sheet.pivotX : 0.5;
    const pivotY = Number.isFinite(sheet.pivotY) ? sheet.pivotY : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale((fighter.facing < 0 ? -1 : 1) * scale, scale);
    ctx.drawImage(
      entry.image,
      sourceX, sourceY, frameWidth, frameHeight,
      -frameWidth * pivotX, -frameHeight * pivotY,
      frameWidth, frameHeight
    );
    ctx.restore();
    return true;
  }

  drawProjectiles(ctx, arena) {
    for (const projectile of arena.projectileController.projectiles) {
      ctx.save();
      const arcLance=projectile.moveId==="arcLance";
      ctx.fillStyle = arcLance ? "#d99aff" : "#8ecbff";
      ctx.strokeStyle = arcLance ? "#ffe0ff" : "#e6f5ff";
      ctx.lineWidth = arcLance ? 4 : 3;
      ctx.shadowColor = arcLance ? "#d99aff" : "#8ecbff";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(projectile.x,projectile.y,projectile.radius,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawCombatEffects(ctx, effects) {
    if (!effects?.particles?.length) return;
    ctx.save();
    ctx.lineCap = "round";
    for (const particle of effects.particles) {
      const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = particle.kind === "ring" ? 10 : 7;
      if (particle.kind === "ring") {
        ctx.lineWidth = Math.max(1, particle.width * alpha);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.lineWidth = Math.max(1, particle.size * alpha);
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - particle.vx * 0.04, particle.y - particle.vy * 0.04);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawCombatBoxes(ctx, arena) {
    ctx.save();
    if(this.showHitboxes){
      const fighters=[arena.player,arena.opponent];
      ctx.lineWidth=2;
      ctx.setLineDash([5,4]);
      for(const fighter of fighters){
        const hurtbox=getHurtbox(fighter);
        ctx.strokeStyle=fighter===arena.player ? "#8ea6ff" : "#c39aff";
        ctx.strokeRect(
          hurtbox.left,hurtbox.top,
          hurtbox.right-hurtbox.left,hurtbox.bottom-hurtbox.top
        );
      }

      const hitbox=getActiveAttackHitbox(arena.player);
      if(hitbox){
        const colors=HITBOX_COLORS[arena.player.actionData.hitLevel] ?? HITBOX_COLORS.mid;
        ctx.setLineDash([]);
        ctx.fillStyle=colors.fill;
        ctx.strokeStyle=colors.stroke;
        ctx.fillRect(hitbox.left,hitbox.top,hitbox.right-hitbox.left,hitbox.bottom-hitbox.top);
        ctx.strokeRect(hitbox.left,hitbox.top,hitbox.right-hitbox.left,hitbox.bottom-hitbox.top);
      }

      const opponentHitbox=getActiveAttackHitbox(arena.opponent);
      if(opponentHitbox){
        const colors=HITBOX_COLORS[arena.opponent.actionData.hitLevel] ?? HITBOX_COLORS.mid;
        ctx.setLineDash([]);
        ctx.fillStyle=colors.fill;
        ctx.strokeStyle=colors.stroke;
        ctx.fillRect(opponentHitbox.left,opponentHitbox.top,opponentHitbox.right-opponentHitbox.left,opponentHitbox.bottom-opponentHitbox.top);
        ctx.strokeRect(opponentHitbox.left,opponentHitbox.top,opponentHitbox.right-opponentHitbox.left,opponentHitbox.bottom-opponentHitbox.top);
      }
    }

    if(arena.lastHit){
      ctx.globalAlpha=Math.min(1,arena.lastHit.remaining/0.12);
      ctx.fillStyle=HITBOX_COLORS[arena.lastHit.hitLevel]?.stroke ?? "#ffe096";
      ctx.font="bold 22px monospace";
      ctx.textAlign="center";
      const level=arena.lastHit.hitLevel?.toUpperCase();
      const outcome=arena.lastHit.outcome==="guardBreak"
        ? "GUARD BREAK"
        : arena.lastHit.outcome==="block"
          ? "BLOCKED"
          : arena.lastHit.outcome==="juggleDrop"
            ? "JUGGLE DROP"
            : "HIT";
      const label=[level,arena.lastHit.moveName.toUpperCase(),outcome].filter(Boolean).join(" ");
      ctx.fillText(label,arena.lastHit.x,arena.lastHit.y);
    }
    ctx.restore();
  }

  drawHud(ctx, arena, onlineView = null) {
    const guardWidth = fighter => 300 * Math.max(0, Math.min(1, (fighter.guardMeter ?? 100) / 100));
    const slot0Name = (arena.player.displayName ?? "PLAYER 01").toUpperCase();
    const slot1Name = (arena.opponent.displayName ?? "CPU RIVAL").toUpperCase();
    const leftLabel = onlineView
      ? (onlineView.localSlot === 0 ? `${slot0Name} · YOU` : `${slot0Name} · RIVAL`)
      : "PLAYER 01";
    const rightLabel = onlineView
      ? (onlineView.localSlot === 1 ? `${slot1Name} · YOU` : `${slot1Name} · RIVAL`)
      : (arena.opponent.displayName ?? "CPU RIVAL");

    ctx.fillStyle = COLORS.text; ctx.font = "bold 16px monospace"; ctx.textAlign = "left"; ctx.fillText(leftLabel,32,22);
    ctx.textAlign = "right"; ctx.fillText(rightLabel,arena.width-32,22);
    ctx.fillStyle = "#302d35"; ctx.fillRect(32,30,300,12); ctx.fillRect(arena.width-332,30,300,12);
    ctx.fillStyle = COLORS.player; ctx.fillRect(32,30,300*arena.player.health,12);
    ctx.fillStyle = COLORS.opponent; ctx.fillRect(arena.width-332+300*(1-arena.opponent.health),30,300*arena.opponent.health,12);

    ctx.fillStyle = "#302d35";
    ctx.fillRect(32,51,300,5);
    ctx.fillRect(arena.width-332,51,300,5);
    ctx.fillStyle = "#8ecbff";
    ctx.fillRect(32,51,guardWidth(arena.player),5);
    const opponentGuardWidth = guardWidth(arena.opponent);
    ctx.fillRect(arena.width-332+300-opponentGuardWidth,51,opponentGuardWidth,5);
    ctx.fillStyle = COLORS.text; ctx.font = "8px monospace"; ctx.textAlign = "left"; ctx.fillText("GUARD",32,67);
    ctx.textAlign = "right"; ctx.fillText("GUARD",arena.width-32,67);

    const rounds = arena.rounds;
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.accent;
    ctx.font = "bold 20px monospace";
    ctx.fillText(arena.trainingMode ? "TRAINING" : String(Math.ceil(rounds.timerRemaining)),arena.width/2,42);
    ctx.fillStyle = COLORS.text;
    ctx.font = "bold 9px monospace";
    ctx.fillText(arena.trainingMode ? "DUMMY · AUTO-RECOVERY" : "ROUND " + rounds.roundNumber,arena.width/2,66);
    ctx.font = "bold 11px monospace";
    ctx.fillText(arena.trainingMode ? "PRACTICE MODE" : rounds.score.player + "  -  " + rounds.score.opponent,arena.width/2,82);
  }

  drawOnlineHud(ctx, arena, onlineView) {
    if (!onlineView) return;
    const stats = onlineView.stats;
    const pingText = Number.isFinite(onlineView.rttMs) ? `${onlineView.rttMs}MS` : "--MS";
    const delayText = `D:${onlineView.inputDelay}F`;
    const rbText = `RB:${stats?.lastRollbackFrames ?? 0}F`;
    const syncText = stats?.desynced
      ? "DESYNC!"
      : stats?.stalled
        ? "WAITING..."
        : stats?.lastVerifiedChecksum
          ? `SYNC ${stats.lastVerifiedChecksum.slice(0, 4).toUpperCase()}`
          : "P2P LIVE";

    const label = `ONLINE · ${pingText} · ${delayText} · ${rbText} · ${syncText}`;
    ctx.save();
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    const badgeWidth = Math.max(290, ctx.measureText(label).width + 24);
    ctx.fillStyle = stats?.desynced
      ? "rgba(110, 22, 36, .88)"
      : stats?.stalled
        ? "rgba(92, 66, 16, .86)"
        : "rgba(14, 12, 22, .78)";
    ctx.fillRect(arena.width / 2 - badgeWidth / 2, 89, badgeWidth, 18);
    ctx.strokeStyle = stats?.desynced ? "#ff7a90" : stats?.stalled ? "#ffe096" : "#4b415a";
    ctx.lineWidth = 1;
    ctx.strokeRect(arena.width / 2 - badgeWidth / 2, 89, badgeWidth, 18);
    ctx.fillStyle = stats?.desynced ? "#ffd1d9" : stats?.stalled ? "#ffe096" : "#d9c8f0";
    ctx.fillText(label, arena.width / 2, 102);
    ctx.restore();
  }

  drawComboCounter(ctx, arena, onlineView = null) {
    const localFighter = onlineView?.localSlot === 1 ? arena.opponent : arena.player;
    const combo = arena.comboTracker?.getComboForAttacker(localFighter);
    if(!combo || combo.hitCount<2) return;
    ctx.save();
    ctx.textAlign="center";
    ctx.fillStyle=combo.airCombo ? "#8ecbff" : "#ffe096";
    ctx.font="bold 20px monospace";
    const yBase = onlineView ? 132 : 112;
    ctx.fillText((combo.airCombo ? "AIR COMBO" : "COMBO") + " x" + combo.hitCount,arena.width/2,yBase);
    ctx.fillStyle=COLORS.text;
    ctx.font="bold 10px monospace";
    ctx.fillText((combo.totalDamage*100).toFixed(1) + "% DAMAGE",arena.width/2,yBase + 16);
    ctx.restore();
  }

  drawInputBuffer(ctx, arena, onlineView = null) {
    const buffer = onlineView?.localSlot === 1 ? arena.opponentInputBuffer : arena.inputBuffer;
    const remaining = buffer?.remainingFrames(arena.inputFrame ?? 0) ?? 0;
    const action = buffer?.pending?.action;
    if (!remaining || !action) return;
    ctx.save();
    ctx.fillStyle="#ffe096";
    ctx.font="bold 11px monospace";
    ctx.textAlign="left";
    const label=action==="special" && buffer.pending?.specialMove==="arcLance"
      ? "ARC LANCE"
      : action.toUpperCase();
    ctx.fillText("BUFFER " + label + " · " + remaining + "F",32,arena.height-18);
    ctx.restore();
  }

  drawCommandFeedback(ctx, arena) {
    if (!(arena.commandFeedbackRemaining > 0) || !arena.commandFeedbackText) return;
    ctx.save();
    ctx.fillStyle = "#8ecbff";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(arena.commandFeedbackText + " · SPECIAL", arena.width/2, arena.height-18);
    ctx.restore();
  }

  drawRoundOverlay(ctx, arena, onlineView = null) {
    const rounds = arena.rounds;
    let headline = null;
    let detail = "";
    let prompt = "";

    const winnerLabel = winner => {
      if (!onlineView) {
        return winner === "player" ? "PLAYER 01" : "CPU RIVAL";
      }
      const winnerSlot = winner === "player" ? 0 : 1;
      return winnerSlot === onlineView.localSlot ? "YOU" : "RIVAL";
    };

    if (rounds.phase === ROUND_PHASES.ROUND_INTRO) {
      headline = "ROUND " + rounds.roundNumber;
      detail = "GET READY";
    } else if (rounds.phase === ROUND_PHASES.ROUND_OVER) {
      headline = rounds.roundWinner
        ? winnerLabel(rounds.roundWinner) + " WINS ROUND"
        : "ROUND DRAW";
      detail = rounds.resultReason === "timeout"
        ? "TIME UP"
        : rounds.resultReason === "doubleKO"
          ? "DOUBLE K.O."
          : "K.O.";
    } else if (rounds.phase === ROUND_PHASES.MATCH_OVER) {
      headline = winnerLabel(rounds.matchWinner) + " WINS";
      detail = onlineView ? "ONLINE MATCH COMPLETE" : "MATCH COMPLETE";
      if (onlineView) {
        const votes = Number(Boolean(onlineView.localRematchVote)) + Number(Boolean(onlineView.remoteRematchVote));
        prompt = `REMATCH VOTES: ${votes}/2 · USE MENU BELOW`;
      } else {
        prompt = "PRESS ENTER TO REMATCH";
      }
    } else if (rounds.phase === ROUND_PHASES.ACTIVE && rounds.bannerRemaining > 0) {
      headline = rounds.bannerText;
    }

    if (!headline) return;

    const isFightBanner = rounds.phase === ROUND_PHASES.ACTIVE;
    ctx.save();
    ctx.fillStyle = isFightBanner ? "rgba(0,0,0,.48)" : "rgba(0,0,0,.76)";
    ctx.fillRect(150,190,660,160);
    ctx.strokeStyle = "#51495b";
    ctx.lineWidth = 2;
    ctx.strokeRect(150,190,660,160);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.accent;
    ctx.font = "bold " + (isFightBanner ? "30px" : "28px") + " monospace";
    ctx.fillText(headline,arena.width/2,252);
    if (detail) {
      ctx.fillStyle = COLORS.text;
      ctx.font = "bold 13px monospace";
      ctx.fillText(detail,arena.width/2,286);
    }
    if (prompt) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = "bold 12px monospace";
      ctx.fillText(prompt,arena.width/2,316);
    }
    ctx.restore();
  }
}
