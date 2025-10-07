const socket = io();

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const gameScreen = document.getElementById('gameScreen');
const playButton = document.getElementById('playButton');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');
const chatInput = document.getElementById('chatInput');
const chatMessages_el = document.getElementById('chatMessages');

// Game State
let myPlayer = null;
let players = [];
let food = [];
let bombs = [];
let powerups = [];
let particles = [];
let worldWidth = 2000;
let worldHeight = 2000;
let camera = { x: 0, y: 0 };
let keys = {};
let selectedSkin = 'default';
let selectedMode = 'classic'; // Seçilen oyun modu
let mouseX = 0;
let mouseY = 0;
let mouseDown = false;
let controlMode = 'keyboard'; // 'keyboard' veya 'mouse'
let kingId = null; // En büyük oyuncu
let dayNightCycle = 0; // 0-1 arası
let quests = []; // Görevler
let chatMessages = [];

// Mobile Touch Controls
let isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
let joystickActive = false;
let joystickPos = { x: 0, y: 0 };

// Ses efektleri (basit beep sesleri - AudioContext ile)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(frequency, duration, type = 'sine') {
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  
  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  oscillator.frequency.value = frequency;
  oscillator.type = type;
  
  gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
  
  oscillator.start(audioCtx.currentTime);
  oscillator.stop(audioCtx.currentTime + duration);
}

// Parçacık sınıfı
class Particle {
  constructor(x, y, color, velocity = {}) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.vx = velocity.x || (Math.random() - 0.5) * 5;
    this.vy = velocity.y || (Math.random() - 0.5) * 5;
    this.life = 1;
    this.decay = 0.02;
    this.size = Math.random() * 5 + 2;
  }
  
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.life -= this.decay;
    this.vy += 0.1; // Gravity
  }
  
  draw(ctx, camera) {
    ctx.save();
    ctx.globalAlpha = this.life;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x - camera.x, this.y - camera.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Canvas boyutunu ayarla
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Skin seçimi
document.querySelectorAll('.skin-option').forEach(option => {
  option.addEventListener('click', () => {
    document.querySelectorAll('.skin-option').forEach(o => o.classList.remove('selected'));
    option.classList.add('selected');
    selectedSkin = option.dataset.skin;
  });
});

// Mod seçimi
document.querySelectorAll('.mode-option').forEach(option => {
  option.addEventListener('click', () => {
    document.querySelectorAll('.mode-option').forEach(o => o.classList.remove('selected'));
    option.classList.add('selected');
    selectedMode = option.dataset.mode;
  });
});

// Renk değerleri
const colorMap = {
  'red': '#ff4757',
  'blue': '#3742fa',
  'green': '#2ed573',
  'yellow': '#ffa502',
  'purple': '#a29bfe',
  'orange': '#fd79a8',
  'brown': '#6d5a4f'
};

// Oyuna katıl
playButton.addEventListener('click', () => {
  const nickname = nicknameInput.value.trim() || `Player${Math.floor(Math.random() * 1000)}`;
  socket.emit('joinGame', { nickname, skin: selectedSkin, mode: selectedMode });
});

nicknameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    playButton.click();
  }
});

// Mobile controls göster/gizle
if (isMobile) {
  document.getElementById('mobileControls').classList.remove('hidden');
  controlMode = 'joystick';
}

// Socket Events
socket.on('playerJoined', (data) => {
  myPlayer = data.player;
  worldWidth = data.worldSize.width;
  worldHeight = data.worldSize.height;
  
  loginScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  
  // Görevleri başlat
  initQuests();
  
  updateHUD();
});

socket.on('gameState', (state) => {
  const oldPlayers = [...players];
  
  players = state.players;
  food = state.food;
  bombs = state.bombs;
  powerups = state.powerups || [];
  kingId = state.kingId || null;
  
  // Yeni oyuncu geldiğinde ses çal
  if (players.length > oldPlayers.length) {
    playSound(400, 0.1);
  }
  
  // Debug: İlk kez veri geldiğinde konsola yazdır
  if (players.length > 0 && !window.debugLogged) {
    console.log('🎮 Oyun Durumu:', {
      oyuncular: players.length,
      yemekler: food.length,
      benimKonum: myPlayer ? `(${Math.floor(myPlayer.x)}, ${Math.floor(myPlayer.y)})` : 'Yok'
    });
    window.debugLogged = true;
  }
  
  // Kendi oyuncuyu güncelle
  const me = players.find(p => p.id === myPlayer?.id);
  if (me) {
    // Seviye atlama kontrolü
    if (myPlayer && me.level > myPlayer.level) {
      createLevelUpEffect(me.x, me.y);
      playSound(800, 0.3, 'square');
      showNotification('⭐ Seviye Atladın! Level ' + me.level, 'success');
    }
    
    myPlayer = me;
    updateHUD();
    updateQuests();
  }
});

socket.on('leaderboard', (leaderboard) => {
  updateLeaderboard(leaderboard);
});

socket.on('playerCount', (count) => {
  document.getElementById('onlineCount').textContent = count;
});

socket.on('chatMessage', (data) => {
  addChatMessage(data.nickname, data.message, data.type || 'player');
});

socket.on('gameEvents', (events) => {
  events.forEach(event => {
    if (event.type === 'eat') {
      createEatEffect(event.x, event.y, colorMap[event.color] || event.color);
    } else if (event.type === 'death') {
      createDeathEffect(event.x, event.y, colorMap[event.color] || event.color);
    } else if (event.type === 'powerup') {
      createEatEffect(event.x, event.y, event.powerupType === 'speed' ? '#ffa502' : '#3742fa');
      playSound(700, 0.2, 'triangle');
    } else if (event.type === 'respawn') {
      // Kendi karakterimiz yeniden spawn olduysa
      if (event.playerId === myPlayer?.id) {
        playSound(400, 0.5, 'sine');
        showNotification('💀 Öldün! Yeniden doğdun!', 'warning');
      }
    }
  });
});

// Klavye kontrolleri
let keyUpdateInterval = null;

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  
  // Hareket tuşları
  if (['w', 'a', 's', 'd'].includes(key)) {
    controlMode = 'keyboard';
    keys[key] = true;
    sendMovement();
  }
  
  // Space - Bomba
  if (e.code === 'Space') {
    e.preventDefault();
    socket.emit('shootBomb');
    playSound(300, 0.15, 'square');
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(key)) {
    keys[key] = false;
    sendMovement();
  }
});

// Mouse kontrolleri
canvas.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  
  if (mouseDown) {
    controlMode = 'mouse';
    sendMouseMovement();
  }
});

canvas.addEventListener('mousedown', (e) => {
  mouseDown = true;
  controlMode = 'mouse';
  mouseX = e.clientX;
  mouseY = e.clientY;
  
  // Cursor stilini değiştir
  canvas.classList.add('mouse-mode');
  
  // Sağ tık = bomba
  if (e.button === 2) {
    e.preventDefault();
    socket.emit('shootBomb');
    playSound(300, 0.15, 'square');
  } else {
    sendMouseMovement();
  }
});

canvas.addEventListener('mouseup', (e) => {
  mouseDown = false;
  
  // Cursor stilini geri al
  canvas.classList.remove('mouse-mode');
  
  // Mouse bırakıldığında dur
  if (controlMode === 'mouse') {
    socket.emit('playerMove', { mode: 'stop' });
  }
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault(); // Sağ tık menüsünü engelle
});

// Chat input
chatInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && chatInput.value.trim()) {
    socket.emit('chatMessage', chatInput.value.trim());
    chatInput.value = '';
  }
});

// Mouse ile sürekli hareket
setInterval(() => {
  if (mouseDown && controlMode === 'mouse') {
    sendMouseMovement();
  }
}, 50); // 20 FPS mouse update

function sendMovement() {
  socket.emit('playerMove', {
    mode: 'keyboard',
    keys: keys
  });
  
  // Kontrol modu göstergesi
  const controlModeEl = document.getElementById('controlMode');
  if (controlModeEl) {
    controlModeEl.textContent = '⌨️ Klavye';
    controlModeEl.classList.remove('mouse-active');
  }
}

function sendMouseMovement() {
  if (!myPlayer) return;
  
  // Mouse pozisyonunu world koordinatına çevir
  const worldMouseX = mouseX + camera.x;
  const worldMouseY = mouseY + camera.y;
  
  // Hedefe olan yönü hesapla
  const dx = worldMouseX - myPlayer.x;
  const dy = worldMouseY - myPlayer.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  
  if (distance > 10) { // Minimum mesafe
    socket.emit('playerMove', {
      mode: 'mouse',
      targetX: worldMouseX,
      targetY: worldMouseY
    });
  }
  
  // Kontrol modu göstergesi
  const controlModeEl = document.getElementById('controlMode');
  if (controlModeEl) {
    controlModeEl.textContent = '🖱️ Mouse';
    controlModeEl.classList.add('mouse-active');
  }
}

// HUD Güncelleme
function updateHUD() {
  if (!myPlayer) return;
  
  document.getElementById('playerNickname').textContent = myPlayer.nickname;
  document.getElementById('playerScore').textContent = Math.floor(myPlayer.score);
  document.getElementById('playerSize').textContent = Math.floor(myPlayer.radius);
  document.getElementById('playerLevel').textContent = myPlayer.level || 1;
  document.getElementById('playerKills').textContent = myPlayer.kills || 0;
  document.getElementById('playerDeaths').textContent = myPlayer.deaths || 0;
  
  const colorBadge = document.getElementById('playerColorBadge');
  colorBadge.style.backgroundColor = colorMap[myPlayer.color] || myPlayer.color;
  
  // Team bilgisi göster
  const teamInfo = document.getElementById('teamInfo');
  if (myPlayer.team) {
    teamInfo.classList.remove('hidden');
    teamInfo.className = `team-info ${myPlayer.team}`;
    teamInfo.querySelector('#teamName').textContent = 
      myPlayer.team === 'red' ? '🔴 Red Team' : '🔵 Blue Team';
  } else {
    teamInfo.classList.add('hidden');
  }
  
  // Ranked bilgisi göster
  const rankedInfo = document.getElementById('rankedInfo');
  if (myPlayer.elo) {
    rankedInfo.classList.remove('hidden');
    document.getElementById('playerElo').textContent = Math.floor(myPlayer.elo);
    document.getElementById('playerRank').textContent = myPlayer.rank || 'Bronze';
  } else {
    rankedInfo.classList.add('hidden');
  }
  
  // XP Bar
  const xpNeeded = myPlayer.level * 100;
  const xpPercent = (myPlayer.xp / xpNeeded) * 100;
  document.getElementById('xpFill').style.width = xpPercent + '%';
  document.getElementById('xpText').textContent = `${myPlayer.xp}/${xpNeeded} XP`;
  
  // Cooldown
  const cooldownPercent = Math.max(0, 100 - (myPlayer.bombCooldown / 50));
  document.getElementById('cooldownFill').style.width = cooldownPercent + '%';
  document.getElementById('cooldownText').textContent = 
    cooldownPercent >= 100 ? 'READY!' : Math.ceil((100 - cooldownPercent) / 20) + 's';
  
  // Power-up durumu
  const shieldStatus = document.getElementById('shieldStatus');
  const speedStatus = document.getElementById('speedStatus');
  const kingStatus = document.getElementById('kingStatus');
  
  if (myPlayer.shield) {
    shieldStatus.classList.remove('hidden');
  } else {
    shieldStatus.classList.add('hidden');
  }
  
  if (myPlayer.speedBoost) {
    speedStatus.classList.remove('hidden');
  } else {
    speedStatus.classList.add('hidden');
  }
  
  // Kral modu
  if (kingId === myPlayer.id) {
    kingStatus.classList.remove('hidden');
  } else {
    kingStatus.classList.add('hidden');
  }
}

function updateLeaderboard(leaderboard) {
  const list = document.getElementById('leaderboardList');
  list.innerHTML = '';
  
  leaderboard.forEach((player, index) => {
    const item = document.createElement('div');
    item.className = 'leaderboard-item';
    item.innerHTML = `
      <div class="player-name">
        <span>${index + 1}.</span>
        <div class="leaderboard-color" style="background: ${colorMap[player.color] || player.color}"></div>
        <span>${player.nickname}</span>
      </div>
      <span>${Math.floor(player.score)}</span>
    `;
    list.appendChild(item);
  });
}

// Çizim
function draw() {
  // Gece/Gündüz döngüsü
  dayNightCycle += 0.0005;
  if (dayNightCycle > 1) dayNightCycle = 0;
  
  const brightness = 0.7 + Math.sin(dayNightCycle * Math.PI * 2) * 0.3;
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Gece/gündüz arka plan
  const gradient = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, 0,
    canvas.width / 2, canvas.height / 2, canvas.width
  );
  
  if (brightness < 0.8) {
    // Gece
    gradient.addColorStop(0, `rgba(15, 20, 25, ${1 - brightness * 0.5})`);
    gradient.addColorStop(1, `rgba(5, 10, 15, ${1 - brightness * 0.3})`);
  } else {
    // Gündüz
    gradient.addColorStop(0, `rgba(15, 20, 25, ${1 - brightness})`);
    gradient.addColorStop(1, 'rgba(15, 20, 25, 0.8)');
  }
  
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  if (!myPlayer) {
    requestAnimationFrame(draw);
    return;
  }
  
  // Global brightness
  ctx.save();
  ctx.globalAlpha = brightness;
  
  // Kamera - oyuncuyu takip et
  camera.x = myPlayer.x - canvas.width / 2;
  camera.y = myPlayer.y - canvas.height / 2;
  
  // Grid çiz
  drawGrid();
  
  // Yemekleri çiz
  if (food && food.length > 0) {
    food.forEach(f => {
      drawCircle(f.x, f.y, f.radius, colorMap[f.color] || f.color);
    });
  }
  
  // Power-up'ları çiz
  if (powerups && powerups.length > 0) {
    powerups.forEach(p => {
      drawPowerup(p);
    });
  }
  
  // Bombaları çiz
  if (bombs && bombs.length > 0) {
    bombs.forEach(bomb => {
      drawCircle(bomb.x, bomb.y, bomb.radius, colorMap[bomb.color] || bomb.color, true);
    });
  }
  
  // Oyuncuları çiz
  if (players && players.length > 0) {
    players.forEach(player => {
      const isMe = player.id === myPlayer.id;
      drawPlayer(player, isMe);
    });
  }
  
  // Parçacıkları çiz ve güncelle
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    particles[i].draw(ctx, camera);
    
    if (particles[i].life <= 0) {
      particles.splice(i, 1);
    }
  }
  
  ctx.restore(); // Brightness restore
  
  // Mouse hedef göstergesi
  if (mouseDown && controlMode === 'mouse' && myPlayer) {
    const targetScreenX = mouseX;
    const targetScreenY = mouseY;
    
    // Hedef çemberi
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(targetScreenX, targetScreenY, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Oyuncudan hedefe çizgi
    const playerScreenX = myPlayer.x - camera.x;
    const playerScreenY = myPlayer.y - camera.y;
    
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(playerScreenX, playerScreenY);
    ctx.lineTo(targetScreenX, targetScreenY);
    ctx.stroke();
  }
  
  // Mini map çiz
  drawMinimap();
  
  requestAnimationFrame(draw);
}

function drawGrid() {
  const gridSize = 50;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  
  const startX = Math.floor(camera.x / gridSize) * gridSize;
  const startY = Math.floor(camera.y / gridSize) * gridSize;
  
  for (let x = startX; x < camera.x + canvas.width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x - camera.x, 0);
    ctx.lineTo(x - camera.x, canvas.height);
    ctx.stroke();
  }
  
  for (let y = startY; y < camera.y + canvas.height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y - camera.y);
    ctx.lineTo(canvas.width, y - camera.y);
    ctx.stroke();
  }
}

function drawCircle(x, y, radius, color, glowing = false) {
  const screenX = x - camera.x;
  const screenY = y - camera.y;
  
  // Ekran dışındaysa çizme
  if (screenX < -radius || screenX > canvas.width + radius ||
      screenY < -radius || screenY > canvas.height + radius) {
    return;
  }
  
  ctx.beginPath();
  ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
  
  if (glowing) {
    ctx.shadowBlur = 20;
    ctx.shadowColor = color;
  }
  
  ctx.fillStyle = color;
  ctx.fill();
  
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  
  ctx.shadowBlur = 0;
}

function drawPlayer(player, isMe) {
  const screenX = player.x - camera.x;
  const screenY = player.y - camera.y;
  
  // Kalkan efekti
  if (player.shield) {
    ctx.beginPath();
    ctx.arc(screenX, screenY, player.radius + 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.6)';
    ctx.lineWidth = 4;
    ctx.stroke();
    
    ctx.beginPath();
    ctx.arc(screenX, screenY, player.radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  
  // Hız boost efekti
  if (player.speedBoost) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(screenX - i * 5, screenY, player.radius - i * 2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 200, 0, ${0.3 - i * 0.1})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  
  // Halo efekti (sadece kendi karakterimiz için)
  if (isMe) {
    ctx.beginPath();
    ctx.arc(screenX, screenY, player.radius + 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  
  // Oyuncu dairesi
  const gradient = ctx.createRadialGradient(
    screenX, screenY, 0,
    screenX, screenY, player.radius
  );
  gradient.addColorStop(0, colorMap[player.color] || player.color);
  gradient.addColorStop(1, shadeColor(colorMap[player.color] || player.color, -30));
  
  ctx.beginPath();
  ctx.arc(screenX, screenY, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();
  
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  
  // Skin emoji
  if (player.skin && player.skin !== 'default') {
    const skinEmoji = {
      'star': '⭐',
      'heart': '❤️',
      'fire': '🔥'
    };
    ctx.font = `${player.radius * 1.5}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(skinEmoji[player.skin] || '', screenX, screenY);
  }
  
  // İsim
  ctx.fillStyle = 'white';
  ctx.font = 'bold 14px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  // İsim arkaplanı
  const textWidth = ctx.measureText(player.nickname).width;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(screenX - textWidth/2 - 5, screenY - player.radius - 25, textWidth + 10, 20);
  
  ctx.fillStyle = 'white';
  ctx.fillText(player.nickname, screenX, screenY - player.radius - 15);
  
  // Level badge
  if (player.level && player.level > 1) {
    ctx.fillStyle = 'rgba(255, 215, 0, 0.9)';
    ctx.beginPath();
    ctx.arc(screenX + player.radius - 5, screenY - player.radius + 5, 12, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = 'black';
    ctx.font = 'bold 10px Arial';
    ctx.fillText(player.level, screenX + player.radius - 5, screenY - player.radius + 5);
  }
  
  // Team badge (Team Battle modunda)
  if (player.team) {
    const teamEmoji = player.team === 'red' ? '🔴' : '🔵';
    ctx.font = '16px Arial';
    ctx.fillText(teamEmoji, screenX - player.radius - 10, screenY - player.radius);
  }
  
  // Flag indicator (CTF modunda)
  if (player.hasFlag) {
    ctx.font = '20px Arial';
    ctx.fillText('🚩', screenX, screenY - player.radius - 40);
  }
  
  // Bot indicator
  if (player.isBot) {
    ctx.font = '12px Arial';
    ctx.fillText('🤖', screenX + player.radius + 5, screenY - player.radius);
  }
  
  // Kral tacı
  if (kingId === player.id) {
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Parıltı efekti
    const time = Date.now() * 0.003;
    const glow = Math.sin(time) * 5;
    
    ctx.shadowBlur = 15 + glow;
    ctx.shadowColor = '#ffd700';
    ctx.fillText('👑', screenX, screenY - player.radius - 30);
    ctx.shadowBlur = 0;
  }
}

function shadeColor(color, percent) {
  const num = parseInt(color.replace("#",""), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) + amt;
  const G = (num >> 8 & 0x00FF) + amt;
  const B = (num & 0x0000FF) + amt;
  return "#" + (0x1000000 + (R<255?R<1?0:R:255)*0x10000 +
    (G<255?G<1?0:G:255)*0x100 + (B<255?B<1?0:B:255))
    .toString(16).slice(1);
}

// Power-up çizimi
function drawPowerup(powerup) {
  const screenX = powerup.x - camera.x;
  const screenY = powerup.y - camera.y;
  
  // Ekran dışındaysa çizme
  if (screenX < -50 || screenX > canvas.width + 50 ||
      screenY < -50 || screenY > canvas.height + 50) {
    return;
  }
  
  const time = Date.now() * 0.003;
  const pulse = Math.sin(time) * 3;
  
  // Glow efekti
  ctx.shadowBlur = 20;
  ctx.shadowColor = powerup.type === 'speed' ? '#ffa502' : '#3742fa';
  
  // Power-up dairesi
  ctx.beginPath();
  ctx.arc(screenX, screenY, powerup.radius + pulse, 0, Math.PI * 2);
  ctx.fillStyle = powerup.type === 'speed' ? '#ffa502' : '#3742fa';
  ctx.fill();
  
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 2;
  ctx.stroke();
  
  ctx.shadowBlur = 0;
  
  // Icon
  ctx.fillStyle = 'white';
  ctx.font = 'bold 16px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(powerup.type === 'speed' ? '⚡' : '🛡️', screenX, screenY);
}

// Parçacık efektleri
function createEatEffect(x, y, color) {
  for (let i = 0; i < 8; i++) {
    particles.push(new Particle(x, y, color));
  }
  playSound(600, 0.05);
}

function createLevelUpEffect(x, y) {
  for (let i = 0; i < 30; i++) {
    particles.push(new Particle(x, y, '#ffd700', {
      x: (Math.random() - 0.5) * 8,
      y: (Math.random() - 0.5) * 8
    }));
  }
}

function createDeathEffect(x, y, color) {
  for (let i = 0; i < 50; i++) {
    particles.push(new Particle(x, y, color, {
      x: (Math.random() - 0.5) * 10,
      y: (Math.random() - 0.5) * 10
    }));
  }
  playSound(200, 0.3, 'sawtooth');
}

// Bildirim sistemi
function showNotification(message, type = 'info') {
  const container = document.getElementById('notifications');
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  
  container.appendChild(notification);
  
  // 3 saniye sonra kaldır
  setTimeout(() => {
    notification.remove();
  }, 3000);
}

// Mini Map
function drawMinimap() {
  const scale = 120 / worldWidth;
  
  minimapCtx.fillStyle = 'rgba(0, 0, 0, 0.8)';
  minimapCtx.fillRect(0, 0, 120, 120);
  
  // Oyuncuları çiz
  players.forEach(player => {
    const x = player.x * scale;
    const y = player.y * scale;
    const size = Math.max(2, player.radius * scale);
    
    minimapCtx.fillStyle = colorMap[player.color] || player.color;
    minimapCtx.beginPath();
    minimapCtx.arc(x, y, size, 0, Math.PI * 2);
    minimapCtx.fill();
    
    // Kendi oyuncumuz
    if (player.id === myPlayer?.id) {
      minimapCtx.strokeStyle = 'white';
      minimapCtx.lineWidth = 2;
      minimapCtx.stroke();
    }
    
    // Kral
    if (kingId === player.id) {
      minimapCtx.fillStyle = '#ffd700';
      minimapCtx.font = '10px Arial';
      minimapCtx.fillText('👑', x - 4, y - size - 2);
    }
  });
  
  // Sınırlar
  minimapCtx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  minimapCtx.lineWidth = 1;
  minimapCtx.strokeRect(0, 0, 120, 120);
}

// Chat
function addChatMessage(nickname, message, type = 'player') {
  const messageEl = document.createElement('div');
  messageEl.className = `chat-message ${type}`;
  
  if (type === 'system') {
    messageEl.textContent = message;
  } else {
    messageEl.innerHTML = `<span class="nickname" style="color: ${getRandomChatColor()}">${nickname}:</span> ${message}`;
  }
  
  chatMessages_el.appendChild(messageEl);
  chatMessages_el.scrollTop = chatMessages_el.scrollHeight;
  
  // Maksimum 50 mesaj
  if (chatMessages_el.children.length > 50) {
    chatMessages_el.removeChild(chatMessages_el.firstChild);
  }
}

function getRandomChatColor() {
  const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#feca57', '#48dbfb', '#ff9ff3'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// Görev Sistemi
function initQuests() {
  quests = [
    { id: 1, title: '🎯 İlk Öldürme', desc: 'Bir oyuncu öldür', target: 1, current: 0, reward: 50, completed: false },
    { id: 2, title: '⏱️ Hayatta Kal', desc: '60 saniye hayatta kal', target: 60, current: 0, reward: 100, completed: false },
    { id: 3, title: '📊 Skor Topla', desc: '500 skor topla', target: 500, current: 0, reward: 150, completed: false },
    { id: 4, title: '👑 Kral Ol', desc: 'En büyük oyuncu ol', target: 1, current: 0, reward: 200, completed: false }
  ];
  
  // Hayatta kalma timer
  setInterval(() => {
    if (myPlayer && !quests[1].completed) {
      quests[1].current++;
      updateQuests();
    }
  }, 1000);
  
  updateQuests();
}

function updateQuests() {
  if (!myPlayer) return;
  
  // Kill quest
  if (quests[0] && !quests[0].completed) {
    quests[0].current = myPlayer.kills || 0;
  }
  
  // Score quest
  if (quests[2] && !quests[2].completed) {
    quests[2].current = Math.floor(myPlayer.score);
  }
  
  // King quest
  if (quests[3] && !quests[3].completed) {
    quests[3].current = kingId === myPlayer.id ? 1 : 0;
  }
  
  // Tamamlanma kontrolü
  quests.forEach(quest => {
    if (!quest.completed && quest.current >= quest.target) {
      quest.completed = true;
      showNotification(`✅ Görev Tamamlandı! +${quest.reward} XP`, 'success');
      playSound(1000, 0.5, 'sine');
      // XP kazandır (server'a gönder)
      socket.emit('questCompleted', { questId: quest.id, reward: quest.reward });
    }
  });
  
  renderQuests();
}

function renderQuests() {
  const container = document.getElementById('questList');
  container.innerHTML = '';
  
  quests.forEach(quest => {
    const questEl = document.createElement('div');
    questEl.className = `quest-item ${quest.completed ? 'completed' : ''}`;
    
    
    const progress = Math.min(100, (quest.current / quest.target) * 100);
    
    questEl.innerHTML = `
      <div class="quest-title">${quest.title}</div>
      <div class="quest-progress">${quest.current}/${quest.target} (${Math.floor(progress)}%)</div>
      <div class="quest-reward">💰 +${quest.reward} XP</div>
    `;
    
    container.appendChild(questEl);
  });
}

// Mobile Joystick Controls
if (isMobile) {
  const joystick = document.getElementById('joystick');
  const joystickStick = joystick.querySelector('.joystick-stick');
  const mobileBombBtn = document.getElementById('mobileBombBtn');
  
  let joystickCenter = { x: 0, y: 0 };
  let joystickMaxRadius = 35;
  
  joystick.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = joystick.getBoundingClientRect();
    joystickCenter = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
    joystickActive = true;
    controlMode = 'joystick';
  });
  
  joystick.addEventListener('touchmove', (e) => {
    if (!joystickActive) return;
    e.preventDefault();
    
    const touch = e.touches[0];
    const dx = touch.clientX - joystickCenter.x;
    const dy = touch.clientY - joystickCenter.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > joystickMaxRadius) {
      joystickPos.x = (dx / distance) * joystickMaxRadius;
      joystickPos.y = (dy / distance) * joystickMaxRadius;
    } else {
      joystickPos.x = dx;
      joystickPos.y = dy;
    }
    
    joystickStick.style.transform = `translate(calc(-50% + ${joystickPos.x}px), calc(-50% + ${joystickPos.y}px))`;
    
    // Hareket gönder
    if (myPlayer) {
      const angle = Math.atan2(joystickPos.y, joystickPos.x);
      const targetX = myPlayer.x + Math.cos(angle) * 200;
      const targetY = myPlayer.y + Math.sin(angle) * 200;
      socket.emit('playerMove', { targetX, targetY, mode: 'mouse' });
    }
  });
  
  joystick.addEventListener('touchend', (e) => {
    e.preventDefault();
    joystickActive = false;
    joystickPos = { x: 0, y: 0 };
    joystickStick.style.transform = 'translate(-50%, -50%)';
  });
  
  mobileBombBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (myPlayer) {
      socket.emit('shootBomb');
    }
  });
}

// Oyunu başlat
draw();

