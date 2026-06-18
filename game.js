/**
 * Flappy Pig - Core Game Logic with Skin Shop
 * HTML5 Canvas + vanilla JS
 */

// Canvas Setup
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// Fixed virtual resolution for gameplay logic
canvas.width = 480;
canvas.height = 720;

// Game State Enum
const GAME_STATE = {
  START: 0,
  PLAYING: 1,
  GAMEOVER: 2
};

let gameState = GAME_STATE.START;

// DOM Elements
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const shopScreen = document.getElementById('shop-screen');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const shopBtnStart = document.getElementById('shop-btn-start');
const shopBtnGameover = document.getElementById('shop-btn-gameover');
const shopCloseBtn = document.getElementById('shop-close-btn');
const currentScoreEl = document.getElementById('current-score');
const highScoreEl = document.getElementById('high-score');
const finalScoreEl = document.getElementById('final-score');
const bestScoreEl = document.getElementById('best-score');
const roundApplesEl = document.getElementById('round-apples');
const appleBankDisplayEl = document.getElementById('apple-bank-display');
const shopAppleCountEl = document.getElementById('shop-apple-count');
const skinGridEl = document.getElementById('skin-grid');
const effectLayer = document.getElementById('effect-layer');

// Game constants
const GROUND_Y = 640;
const GRAVITY = 0.38;
const JUMP_FORCE = -7.6;
const PIPE_SPEED = 3.2;
const PIPE_SPAWN_INTERVAL = 105;
const PIPE_GAP = 165;
const PIG_COLLISION_RADIUS = 18; // Hitbox radius - NEVER changes regardless of skin

// Game variables
let pig;
let pipes = [];
let clouds = [];
let score = 0;
let highScore = 0;
let frameCounter = 0;
let applesCollectedThisRound = 0;

// =====================
// PERSISTENCE SYSTEM
// =====================
let appleBank = 0;
let unlockedSkins = ['default'];
let equippedSkin = 'default';

// Skin definitions
const SKIN_DEFS = [
  {
    id: 'default',
    name: 'หมูคลาสสิก',
    desc: 'ดีฟอลต์',
    price: 0,
    isDefault: true
  },
  {
    id: 'party_hat',
    name: 'หมูปาร์ตี้ 🎉',
    desc: 'หมวกปาร์ตี้สุดแซ่บ',
    price: 20
  },
  {
    id: 'sunglasses',
    name: 'หมูเท่สุดๆ 😎',
    desc: 'แว่นกันแดดสุดเท่',
    price: 40
  },
  {
    id: 'gold',
    name: 'หมูทองคำ ✨',
    desc: 'หมูทองคำสุดหรู',
    price: 60
  }
];

// Load persisted state
function loadSaveData() {
  try {
    highScore = parseInt(localStorage.getItem('flappy_pig_high_score')) || 0;
    appleBank = parseInt(localStorage.getItem('flappy_pig_apples_bank')) || 0;
    
    const savedSkins = localStorage.getItem('flappy_pig_unlocked_skins');
    if (savedSkins) {
      unlockedSkins = JSON.parse(savedSkins);
    }
    // Ensure default is always unlocked
    if (!unlockedSkins.includes('default')) {
      unlockedSkins.unshift('default');
    }
    
    const savedEquipped = localStorage.getItem('flappy_pig_equipped_skin');
    if (savedEquipped && unlockedSkins.includes(savedEquipped)) {
      equippedSkin = savedEquipped;
    }
  } catch (e) {
    console.warn('LocalStorage not accessible:', e);
  }
}

function savePersistentData() {
  try {
    localStorage.setItem('flappy_pig_high_score', highScore);
    localStorage.setItem('flappy_pig_apples_bank', appleBank);
    localStorage.setItem('flappy_pig_unlocked_skins', JSON.stringify(unlockedSkins));
    localStorage.setItem('flappy_pig_equipped_skin', equippedSkin);
  } catch (e) {
    console.warn('Could not save data:', e);
  }
}

loadSaveData();

// Update HUD displays
function updateHUD() {
  highScoreEl.textContent = highScore;
  bestScoreEl.textContent = highScore;
  appleBankDisplayEl.textContent = appleBank;
  shopAppleCountEl.textContent = appleBank;
}

updateHUD();

// =====================
// CLOUD SYSTEM
// =====================
class Cloud {
  constructor(x, y, speed, scale) {
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.scale = scale;
  }

  update() {
    this.x -= this.speed;
    if (this.x < -100) {
      this.x = canvas.width + 100;
      this.y = Math.random() * 200 + 40;
      this.speed = Math.random() * 0.4 + 0.15;
      this.scale = Math.random() * 0.6 + 0.5;
    }
  }

  draw() {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 20 * this.scale, 0, Math.PI * 2);
    ctx.arc(this.x + 15 * this.scale, this.y - 12 * this.scale, 26 * this.scale, 0, Math.PI * 2);
    ctx.arc(this.x + 40 * this.scale, this.y, 22 * this.scale, 0, Math.PI * 2);
    ctx.arc(this.x + 20 * this.scale, this.y + 12 * this.scale, 20 * this.scale, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

for (let i = 0; i < 4; i++) {
  clouds.push(new Cloud(
    Math.random() * canvas.width * 1.5,
    Math.random() * 200 + 40,
    Math.random() * 0.4 + 0.15,
    Math.random() * 0.6 + 0.5
  ));
}

// =====================
// PIG ENTITY CLASS
// =====================
class Pig {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 120;
    this.y = 300;
    this.radius = 21; // Drawing radius
    this.velocity = 0;
    this.angle = 0;
    this.wingFlap = 0;
    this.idleTimer = 0;
  }

  update(isPlaying) {
    if (isPlaying) {
      this.velocity += GRAVITY;
      this.y += this.velocity;
      this.angle = Math.min(Math.max(this.velocity * 0.06, -0.6), 0.8);
      if (this.velocity < 0) {
        this.wingFlap += 0.45;
      } else {
        this.wingFlap += 0.15;
      }
    } else {
      this.idleTimer += 0.05;
      this.y = 300 + Math.sin(this.idleTimer) * 15;
      this.wingFlap += 0.1;
      this.angle = Math.sin(this.idleTimer) * 0.08;
    }

    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.velocity = 0;
    }
  }

  jump() {
    this.velocity = JUMP_FORCE;
    this.wingFlap = 0;
  }

  // Get skin colors based on equipped skin
  getSkinColors() {
    if (equippedSkin === 'gold') {
      return {
        body: null, // will use gradient
        bodyStroke: '#b8860b',
        snout: null, // will use gradient
        snoutStroke: '#b8860b',
        nostril: '#8B6914',
        earOuter: null,
        earInner: '#f0d060',
        wing: '#fff8dc',
        wingStroke: '#daa520',
        tailStroke: '#b8860b',
        cheek: 'rgba(255, 215, 0, 0.3)',
        isGold: true
      };
    }
    // Default / party_hat / sunglasses use the classic pink
    return {
      body: '#ff79c6',
      bodyStroke: '#d05b9f',
      snout: '#ff92ef',
      snoutStroke: '#d05b9f',
      nostril: '#d05b9f',
      earOuter: '#ff79c6',
      earInner: '#ff92ef',
      wing: '#ffffff',
      wingStroke: '#e0a0c0',
      tailStroke: '#d05b9f',
      cheek: 'rgba(255, 105, 180, 0.4)',
      isGold: false
    };
  }

  draw() {
    this.drawPig(ctx, this.x, this.y, this.radius, this.angle, this.wingFlap, equippedSkin);
  }

  // Shared pig drawing method - used both in-game and in shop previews
  drawPig(c, cx, cy, r, angle, wingFlap, skin) {
    const colors = this.getSkinColorsFor(skin);
    c.save();
    c.translate(cx, cy);
    c.rotate(angle);

    // 1. Curly tail
    c.strokeStyle = colors.tailStroke;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(-r + 2, 6, 6, 0, Math.PI * 1.5);
    c.stroke();

    // 2. Wings
    c.save();
    c.translate(-14, -2);
    const flapAngle = Math.sin(wingFlap) * 0.6;
    c.rotate(flapAngle - 0.2);
    c.fillStyle = colors.wing;
    c.strokeStyle = colors.wingStroke;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(0, 0, 16, 9, Math.PI / 4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();

    // 3. Body
    if (colors.isGold) {
      const bodyGrad = c.createRadialGradient(-5, -5, 3, 0, 0, r);
      bodyGrad.addColorStop(0, '#fff8a8');
      bodyGrad.addColorStop(0.4, '#ffd700');
      bodyGrad.addColorStop(0.8, '#daa520');
      bodyGrad.addColorStop(1, '#b8860b');
      c.fillStyle = bodyGrad;
    } else {
      c.fillStyle = colors.body;
    }
    c.strokeStyle = colors.bodyStroke;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 4. Snout
    if (colors.isGold) {
      const snoutGrad = c.createRadialGradient(r - 5, 2, 1, r - 4, 3, 8);
      snoutGrad.addColorStop(0, '#fff0b0');
      snoutGrad.addColorStop(1, '#daa520');
      c.fillStyle = snoutGrad;
    } else {
      c.fillStyle = colors.snout;
    }
    c.strokeStyle = colors.snoutStroke;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(r - 4, 3, 9, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Nostrils
    c.fillStyle = colors.nostril;
    c.beginPath();
    c.arc(r - 6, 2, 1.5, 0, Math.PI * 2);
    c.arc(r - 2, 4, 1.5, 0, Math.PI * 2);
    c.fill();

    // 5. Eyes
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#000000';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(8, -8, 7, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#000000';
    c.beginPath();
    c.arc(10, -8, 2.5, 0, Math.PI * 2);
    c.fill();

    // 6. Ears
    if (colors.isGold) {
      const earGrad = c.createLinearGradient(-13, -r - 12, 2, -r + 2);
      earGrad.addColorStop(0, '#ffd700');
      earGrad.addColorStop(1, '#daa520');
      c.fillStyle = earGrad;
    } else {
      c.fillStyle = colors.earOuter;
    }
    c.strokeStyle = colors.bodyStroke;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-5, -r + 2);
    c.quadraticCurveTo(-13, -r - 7, -6, -r - 12);
    c.quadraticCurveTo(0, -r - 7, 2, -r + 1);
    c.closePath();
    c.fill();
    c.stroke();
    // Ear inner
    c.fillStyle = colors.earInner;
    c.beginPath();
    c.moveTo(-4, -r + 1);
    c.quadraticCurveTo(-9, -r - 5, -5, -r - 9);
    c.quadraticCurveTo(-1, -r - 5, 0, -r + 1);
    c.closePath();
    c.fill();

    // 7. Cheek
    c.fillStyle = colors.cheek;
    c.beginPath();
    c.arc(4, 7, 5, 0, Math.PI * 2);
    c.fill();

    // ===== SKIN-SPECIFIC ACCESSORIES =====

    // Party Hat (drawn on top of head, does NOT affect hitbox)
    if (skin === 'party_hat') {
      this.drawPartyHat(c, r);
    }

    // Sunglasses (drawn over the eyes, does NOT affect hitbox)
    if (skin === 'sunglasses') {
      this.drawSunglasses(c, r);
    }

    // Gold sparkle particles
    if (skin === 'gold') {
      this.drawGoldSparkles(c, r);
    }

    c.restore();
  }

  drawPartyHat(c, r) {
    const hatBaseY = -r + 2;
    const hatTipY = -r - 32;
    const hatBaseWidth = 14;

    c.save();
    // Hat body - striped cone
    c.beginPath();
    c.moveTo(-hatBaseWidth, hatBaseY);
    c.lineTo(0, hatTipY);
    c.lineTo(hatBaseWidth, hatBaseY);
    c.closePath();

    // Create stripes using a pattern-like gradient
    const hatGrad = c.createLinearGradient(0, hatTipY, 0, hatBaseY);
    hatGrad.addColorStop(0, '#ff6b6b');
    hatGrad.addColorStop(0.2, '#ff6b6b');
    hatGrad.addColorStop(0.2, '#ffd93d');
    hatGrad.addColorStop(0.4, '#ffd93d');
    hatGrad.addColorStop(0.4, '#6bcb77');
    hatGrad.addColorStop(0.6, '#6bcb77');
    hatGrad.addColorStop(0.6, '#4d96ff');
    hatGrad.addColorStop(0.8, '#4d96ff');
    hatGrad.addColorStop(0.8, '#ff6b6b');
    hatGrad.addColorStop(1.0, '#ff6b6b');

    c.fillStyle = hatGrad;
    c.fill();
    c.strokeStyle = '#333';
    c.lineWidth = 1.5;
    c.stroke();

    // Hat base band (elastic)
    c.fillStyle = '#ffd93d';
    c.strokeStyle = '#e0a800';
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(0, hatBaseY, hatBaseWidth + 2, 4, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Pom-pom on top
    c.fillStyle = '#ff6b6b';
    c.strokeStyle = '#cc4444';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, hatTipY - 2, 5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Pom-pom shine
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath();
    c.arc(-1.5, hatTipY - 3.5, 1.8, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  drawSunglasses(c, r) {
    c.save();

    // Bridge connecting two lenses
    c.strokeStyle = '#1a1a2e';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-3, -9);
    c.quadraticCurveTo(3, -12, 8, -9);
    c.stroke();

    // Earpiece (temple arm going to the back)
    c.strokeStyle = '#1a1a2e';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-3, -9);
    c.lineTo(-14, -7);
    c.stroke();

    // Left lens (just decorative on a side view - small)
    c.fillStyle = '#1a1a2e';
    c.strokeStyle = '#333';
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(-1, -8, 5, 5.5, 0.05, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Right lens (main visible one)
    // Lens frame
    c.fillStyle = '#1a1a2e';
    c.strokeStyle = '#333';
    c.lineWidth = 1.8;
    c.beginPath();
    c.ellipse(10, -8, 8, 6.5, 0.05, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Lens gradient reflection
    const lensGrad = c.createLinearGradient(5, -14, 14, -3);
    lensGrad.addColorStop(0, 'rgba(100, 150, 255, 0.35)');
    lensGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
    lensGrad.addColorStop(1, 'rgba(100, 150, 255, 0.15)');
    c.fillStyle = lensGrad;
    c.beginPath();
    c.ellipse(10, -8, 7, 5.5, 0.05, 0, Math.PI * 2);
    c.fill();

    // Small white reflection highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.6)';
    c.beginPath();
    c.ellipse(7, -11, 2.5, 1.5, -0.4, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  drawGoldSparkles(c, r) {
    // Render 3 tiny sparkle stars around the pig that rotate
    const time = Date.now() * 0.003;
    const sparkles = [
      { angle: time, dist: r + 8, size: 3 },
      { angle: time + 2.1, dist: r + 6, size: 2.5 },
      { angle: time + 4.2, dist: r + 10, size: 2 }
    ];

    for (const sp of sparkles) {
      const sx = Math.cos(sp.angle) * sp.dist;
      const sy = Math.sin(sp.angle) * sp.dist;
      const alpha = (Math.sin(time * 2 + sp.angle) + 1) * 0.4 + 0.2;

      c.save();
      c.translate(sx, sy);
      c.fillStyle = `rgba(255, 215, 0, ${alpha})`;

      // Draw 4-pointed star
      c.beginPath();
      c.moveTo(0, -sp.size);
      c.quadraticCurveTo(sp.size * 0.3, -sp.size * 0.3, sp.size, 0);
      c.quadraticCurveTo(sp.size * 0.3, sp.size * 0.3, 0, sp.size);
      c.quadraticCurveTo(-sp.size * 0.3, sp.size * 0.3, -sp.size, 0);
      c.quadraticCurveTo(-sp.size * 0.3, -sp.size * 0.3, 0, -sp.size);
      c.fill();
      c.restore();
    }
  }

  // Skin color helper that takes a specific skin ID (used for preview canvases too)
  getSkinColorsFor(skin) {
    if (skin === 'gold') {
      return {
        body: null, bodyStroke: '#b8860b', snout: null, snoutStroke: '#b8860b',
        nostril: '#8B6914', earOuter: null, earInner: '#f0d060',
        wing: '#fff8dc', wingStroke: '#daa520', tailStroke: '#b8860b',
        cheek: 'rgba(255, 215, 0, 0.3)', isGold: true
      };
    }
    return {
      body: '#ff79c6', bodyStroke: '#d05b9f', snout: '#ff92ef', snoutStroke: '#d05b9f',
      nostril: '#d05b9f', earOuter: '#ff79c6', earInner: '#ff92ef',
      wing: '#ffffff', wingStroke: '#e0a0c0', tailStroke: '#d05b9f',
      cheek: 'rgba(255, 105, 180, 0.4)', isGold: false
    };
  }
}

// =====================
// PIPE CLASS
// =====================
class Pipe {
  constructor(x) {
    this.x = x;
    this.width = 84;
    this.gap = PIPE_GAP;
    this.passed = false;

    const minHeight = 90;
    const maxHeight = GROUND_Y - this.gap - minHeight;
    this.topHeight = Math.floor(Math.random() * (maxHeight - minHeight + 1)) + minHeight;

    this.apple = {
      x: this.x + this.width / 2,
      y: this.topHeight + this.gap / 2,
      radius: 12,
      collected: false,
      pulse: Math.random() * Math.PI * 2
    };
  }

  update() {
    this.x -= PIPE_SPEED;
    this.apple.x -= PIPE_SPEED;
    this.apple.pulse += 0.08;
  }

  draw() {
    const capHeight = 24;
    const capOutset = 6;

    // Top Pipe
    ctx.save();
    let topBodyGrad = ctx.createLinearGradient(this.x, 0, this.x + this.width, 0);
    topBodyGrad.addColorStop(0, '#55efc4');
    topBodyGrad.addColorStop(0.3, '#81ecec');
    topBodyGrad.addColorStop(0.7, '#55efc4');
    topBodyGrad.addColorStop(1, '#00b894');

    ctx.fillStyle = topBodyGrad;
    ctx.strokeStyle = '#1e272e';
    ctx.lineWidth = 3.5;

    ctx.fillRect(this.x, 0, this.width, this.topHeight - capHeight);
    ctx.strokeRect(this.x, -5, this.width, this.topHeight - capHeight + 5);

    let capGrad = ctx.createLinearGradient(this.x - capOutset, 0, this.x + this.width + capOutset, 0);
    capGrad.addColorStop(0, '#81ecec');
    capGrad.addColorStop(0.4, '#55efc4');
    capGrad.addColorStop(1, '#00b894');
    ctx.fillStyle = capGrad;
    ctx.fillRect(this.x - capOutset, this.topHeight - capHeight, this.width + capOutset * 2, capHeight);
    ctx.strokeRect(this.x - capOutset, this.topHeight - capHeight, this.width + capOutset * 2, capHeight);
    ctx.restore();

    // Bottom Pipe
    ctx.save();
    const bottomY = this.topHeight + this.gap;
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#1e272e';
    ctx.lineWidth = 3.5;

    ctx.fillRect(this.x - capOutset, bottomY, this.width + capOutset * 2, capHeight);
    ctx.strokeRect(this.x - capOutset, bottomY, this.width + capOutset * 2, capHeight);

    ctx.fillStyle = topBodyGrad;
    ctx.fillRect(this.x, bottomY + capHeight, this.width, GROUND_Y - (bottomY + capHeight));
    ctx.strokeRect(this.x, bottomY + capHeight, this.width, GROUND_Y - (bottomY + capHeight) + 5);
    ctx.restore();

    this.drawApple();
  }

  drawApple() {
    if (this.apple.collected) return;

    ctx.save();
    const floatOffset = Math.sin(this.apple.pulse) * 4.5;
    ctx.translate(this.apple.x, this.apple.y + floatOffset);

    // Stem
    ctx.strokeStyle = '#7f8c8d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(3, -11, 6, -9);
    ctx.stroke();

    // Leaf
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.ellipse(3, -8, 4.5, 2.5, -Math.PI / 6, 0, Math.PI * 2);
    ctx.fill();

    // Apple body
    let appleGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, this.apple.radius);
    appleGrad.addColorStop(0, '#ff7675');
    appleGrad.addColorStop(0.5, '#e17055');
    appleGrad.addColorStop(0.8, '#d63031');
    appleGrad.addColorStop(1, '#9e2424');

    ctx.fillStyle = appleGrad;
    ctx.strokeStyle = '#1e272e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.apple.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(-4, -4, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

pig = new Pig();

// =====================
// GAME LOGIC
// =====================
function startGame() {
  gameState = GAME_STATE.PLAYING;

  startScreen.classList.remove('active');
  gameOverScreen.classList.remove('active');
  shopScreen.classList.remove('active');

  pig.reset();
  pipes = [];
  score = 0;
  applesCollectedThisRound = 0;
  frameCounter = 0;
  currentScoreEl.textContent = score;

  effectLayer.innerHTML = '';

  pipes.push(new Pipe(canvas.width + 100));
}

function gameOver() {
  gameState = GAME_STATE.GAMEOVER;

  finalScoreEl.textContent = score;
  roundApplesEl.textContent = applesCollectedThisRound;

  if (score > highScore) {
    highScore = score;
  }
  
  savePersistentData();
  updateHUD();

  gameOverScreen.classList.add('active');
}

// Collision helpers
function checkCircleRectCollision(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
  const distanceX = circle.x - closestX;
  const distanceY = circle.y - closestY;
  const distanceSquared = (distanceX * distanceX) + (distanceY * distanceY);
  return distanceSquared < (circle.radius * circle.radius);
}

function triggerAppleEffect(appleX, appleY) {
  const effect = document.createElement('div');
  effect.className = 'floating-score';
  const leftPercent = (appleX / canvas.width) * 100;
  const topPercent = (appleY / canvas.height) * 100;
  effect.style.left = `${leftPercent}%`;
  effect.style.top = `${topPercent}%`;
  effect.innerHTML = '+2 🍎';
  effectLayer.appendChild(effect);
  setTimeout(() => { effect.remove(); }, 800);
}

// =====================
// INPUT CONTROLS
// =====================
function triggerJump() {
  if (gameState === GAME_STATE.PLAYING) {
    pig.jump();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    triggerJump();
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    triggerJump();
  }
});

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  triggerJump();
}, { passive: false });

// =====================
// BUTTON EVENT LISTENERS
// =====================
startBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  startGame();
});

restartBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  startGame();
});

// Track which screen opened the shop so we can return to it
let shopOpenedFrom = 'start';

shopBtnStart.addEventListener('click', (e) => {
  e.stopPropagation();
  shopOpenedFrom = 'start';
  openShop();
});

shopBtnGameover.addEventListener('click', (e) => {
  e.stopPropagation();
  shopOpenedFrom = 'gameover';
  openShop();
});

shopCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  closeShop();
});

// =====================
// SHOP SYSTEM
// =====================
function openShop() {
  startScreen.classList.remove('active');
  gameOverScreen.classList.remove('active');
  shopScreen.classList.add('active');
  updateHUD();
  renderShopCards();
}

function closeShop() {
  shopScreen.classList.remove('active');
  if (shopOpenedFrom === 'gameover') {
    gameOverScreen.classList.add('active');
  } else {
    startScreen.classList.add('active');
  }
}

function buySkin(skinId) {
  const skinDef = SKIN_DEFS.find(s => s.id === skinId);
  if (!skinDef) return;
  if (unlockedSkins.includes(skinId)) return;
  if (appleBank < skinDef.price) return;

  appleBank -= skinDef.price;
  unlockedSkins.push(skinId);
  savePersistentData();
  updateHUD();
  renderShopCards();
}

function equipSkin(skinId) {
  if (!unlockedSkins.includes(skinId)) return;
  equippedSkin = skinId;
  savePersistentData();
  renderShopCards();
}

function renderShopCards() {
  skinGridEl.innerHTML = '';

  for (const skinDef of SKIN_DEFS) {
    const isUnlocked = unlockedSkins.includes(skinDef.id);
    const isEquipped = equippedSkin === skinDef.id;

    // Card container
    const card = document.createElement('div');
    card.className = 'skin-card';
    if (isEquipped) card.classList.add('equipped');
    if (skinDef.id === 'gold') card.classList.add('gold-card');

    // Preview canvas
    const previewCanvas = document.createElement('canvas');
    previewCanvas.className = 'skin-preview-canvas';
    previewCanvas.width = 100;
    previewCanvas.height = 100;
    card.appendChild(previewCanvas);

    // Draw pig preview on the mini canvas
    drawPigPreview(previewCanvas, skinDef.id);

    // Skin name
    const nameEl = document.createElement('div');
    nameEl.className = 'skin-name';
    nameEl.textContent = skinDef.name;
    card.appendChild(nameEl);

    // Price tag
    if (!skinDef.isDefault) {
      const priceEl = document.createElement('div');
      priceEl.className = 'skin-price';
      if (isUnlocked) {
        priceEl.innerHTML = '✅ ปลดล็อกแล้ว';
      } else {
        priceEl.innerHTML = `<span class="apple-emoji">🍎</span> ${skinDef.price} แอปเปิ้ล`;
      }
      card.appendChild(priceEl);
    } else {
      const priceEl = document.createElement('div');
      priceEl.className = 'skin-price';
      priceEl.textContent = '🆓 ฟรี';
      card.appendChild(priceEl);
    }

    // Action button
    const actionBtn = document.createElement('button');
    actionBtn.className = 'skin-action-btn';

    if (isEquipped) {
      actionBtn.className += ' equipped-btn';
      actionBtn.textContent = '✓ สวมใส่อยู่';
      actionBtn.disabled = true;
    } else if (isUnlocked) {
      actionBtn.className += ' equip-btn';
      actionBtn.textContent = 'สวมใส่';
      actionBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        equipSkin(skinDef.id);
      });
    } else {
      actionBtn.className += ' buy-btn';
      if (appleBank >= skinDef.price) {
        actionBtn.textContent = `ซื้อ (${skinDef.price} 🍎)`;
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          buySkin(skinDef.id);
        });
      } else {
        actionBtn.textContent = `${skinDef.price} 🍎 (ไม่พอ)`;
        actionBtn.disabled = true;
      }
    }

    card.appendChild(actionBtn);
    skinGridEl.appendChild(card);
  }
}

// Draw an animated pig preview on a small canvas
let previewAnimFrame = 0;
function drawPigPreview(previewCanvas, skinId) {
  const pc = previewCanvas.getContext('2d');
  const w = previewCanvas.width;
  const h = previewCanvas.height;

  pc.clearRect(0, 0, w, h);

  // Draw sky background circle
  const bgGrad = pc.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, 45);
  bgGrad.addColorStop(0, 'rgba(84, 160, 255, 0.3)');
  bgGrad.addColorStop(1, 'rgba(84, 160, 255, 0.05)');
  pc.fillStyle = bgGrad;
  pc.beginPath();
  pc.arc(w / 2, h / 2, 45, 0, Math.PI * 2);
  pc.fill();

  // Draw a static pig at center
  pig.drawPig(pc, w / 2, h / 2 + 2, 18, 0, Date.now() * 0.003, skinId);
}

// =====================
// RENDERING
// =====================
function drawSkyGradient() {
  let skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  skyGrad.addColorStop(0, '#54a0ff');
  skyGrad.addColorStop(0.6, '#78e08f');
  skyGrad.addColorStop(1, '#f6b93b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawGround() {
  ctx.save();
  ctx.fillStyle = '#2c3e50';
  ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

  ctx.fillStyle = '#2ecc71';
  ctx.fillRect(0, GROUND_Y, canvas.width, 14);

  ctx.strokeStyle = '#27ae60';
  ctx.lineWidth = 3.5;
  const grassOffset = (frameCounter * (gameState === GAME_STATE.PLAYING ? PIPE_SPEED : 0.8)) % 22;
  for (let x = -22; x < canvas.width + 22; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x - grassOffset, GROUND_Y + 14);
    ctx.lineTo(x - grassOffset - 5, GROUND_Y);
    ctx.stroke();
  }
  ctx.restore();
}

// =====================
// MAIN GAME LOOP
// =====================
function loop() {
  frameCounter++;

  drawSkyGradient();

  clouds.forEach(cloud => {
    if (gameState === GAME_STATE.PLAYING || gameState === GAME_STATE.START) {
      cloud.update();
    }
    cloud.draw();
  });

  if (gameState === GAME_STATE.START) {
    pig.update(false);
    pig.draw();
  }
  else if (gameState === GAME_STATE.PLAYING) {
    pig.update(true);

    if (pig.y + pig.radius >= GROUND_Y) {
      gameOver();
    }

    if (frameCounter % PIPE_SPAWN_INTERVAL === 0) {
      pipes.push(new Pipe(canvas.width));
    }

    for (let i = pipes.length - 1; i >= 0; i--) {
      const pipe = pipes[i];
      pipe.update();
      pipe.draw();

      const topRect = {
        x: pipe.x,
        y: 0,
        width: pipe.width,
        height: pipe.topHeight
      };
      const bottomRect = {
        x: pipe.x,
        y: pipe.topHeight + pipe.gap,
        width: pipe.width,
        height: GROUND_Y - (pipe.topHeight + pipe.gap)
      };

      // IMPORTANT: Hitbox uses PIG_COLLISION_RADIUS (18) regardless of skin/accessories
      const pigCollider = { x: pig.x, y: pig.y, radius: PIG_COLLISION_RADIUS };
      if (checkCircleRectCollision(pigCollider, topRect) ||
          checkCircleRectCollision(pigCollider, bottomRect)) {
        gameOver();
      }

      // Apple collection
      if (!pipe.apple.collected) {
        const dx = pig.x - pipe.apple.x;
        const dy = pig.y - (pipe.apple.y + Math.sin(pipe.apple.pulse) * 4.5);
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < pig.radius + pipe.apple.radius) {
          pipe.apple.collected = true;
          score += 2;
          appleBank += 1; // +1 apple to persistent bank per collected apple
          applesCollectedThisRound += 1;
          currentScoreEl.textContent = score;
          appleBankDisplayEl.textContent = appleBank;
          triggerAppleEffect(pipe.apple.x, pipe.apple.y);
        }
      }

      // Score from passing pipes
      if (!pipe.passed && pipe.x + pipe.width / 2 < pig.x) {
        pipe.passed = true;
        score += 1;
        currentScoreEl.textContent = score;
      }

      if (pipe.x < -pipe.width) {
        pipes.splice(i, 1);
      }
    }

    pig.draw();
  }
  else if (gameState === GAME_STATE.GAMEOVER) {
    pipes.forEach(pipe => pipe.draw());

    if (pig.y + pig.radius < GROUND_Y) {
      pig.velocity += GRAVITY;
      pig.y += pig.velocity;
      pig.angle = Math.min(pig.angle + 0.05, Math.PI / 2);
    }
    pig.draw();
  }

  drawGround();

  // Update shop preview canvases if shop is open (live animation)
  if (shopScreen.classList.contains('active')) {
    const previewCanvases = skinGridEl.querySelectorAll('.skin-preview-canvas');
    previewCanvases.forEach((pc, idx) => {
      if (SKIN_DEFS[idx]) {
        drawPigPreview(pc, SKIN_DEFS[idx].id);
      }
    });
  }

  requestAnimationFrame(loop);
}

// Start the game loop
loop();
