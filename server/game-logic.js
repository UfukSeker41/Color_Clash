const Player = require('./player');

class GameLogic {
  constructor() {
    this.players = new Map();
    this.food = [];
    this.bombs = [];
    this.powerups = [];
    this.worldWidth = 2000;
    this.worldHeight = 2000;
    this.foodCount = 100;
    this.gameLoop = null;
    
    this.initFood();
    this.initPowerups();
  }

  initPowerups() {
    // Power-up'ları spawn et
    setInterval(() => {
      if (this.powerups.length < 10) {
        const types = ['speed', 'shield'];
        this.powerups.push({
          id: `powerup_${Date.now()}`,
          x: Math.random() * this.worldWidth,
          y: Math.random() * this.worldHeight,
          radius: 12,
          type: types[Math.floor(Math.random() * types.length)],
          createdAt: Date.now()
        });
      }
    }, 5000); // Her 5 saniyede bir
  }

  initFood() {
    const colors = ['red', 'blue', 'green', 'yellow'];
    for (let i = 0; i < this.foodCount; i++) {
      this.food.push({
        id: `food_${i}`,
        x: Math.random() * this.worldWidth,
        y: Math.random() * this.worldHeight,
        radius: 8, // 5'ten 8'e çıkardık - daha görünür
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  addPlayer(id, nickname, skin = 'default') {
    const x = Math.random() * (this.worldWidth - 100) + 50;
    const y = Math.random() * (this.worldHeight - 100) + 50;
    const player = new Player(id, nickname, x, y, skin);
    this.players.set(id, player);
    return player;
  }

  removePlayer(id) {
    this.players.delete(id);
  }

  getPlayer(id) {
    return this.players.get(id);
  }

  updatePlayer(id, moveData) {
    const player = this.players.get(id);
    if (!player) return;
    
    if (moveData.mode === 'keyboard') {
      player.update(moveData.keys || {}, this.worldWidth, this.worldHeight);
    } else if (moveData.mode === 'mouse') {
      player.updateMouse(moveData.targetX, moveData.targetY, this.worldWidth, this.worldHeight);
    } else if (moveData.mode === 'stop') {
      player.velocity.x = 0;
      player.velocity.y = 0;
    }
  }

  shootBomb(playerId) {
    const player = this.players.get(playerId);
    if (player && player.shootBomb()) {
      const bomb = {
        id: `bomb_${Date.now()}_${playerId}`,
        x: player.x,
        y: player.y,
        radius: 15,
        color: player.color,
        ownerId: playerId,
        velocityX: player.velocity.x * 3 || 5,
        velocityY: player.velocity.y * 3 || 0,
        createdAt: Date.now()
      };
      this.bombs.push(bomb);
      return bomb;
    }
    return null;
  }

  update() {
    // Oyuncu çarpışmalarını kontrol et
    const playerArray = Array.from(this.players.values());
    const events = []; // Collision events
    const deadPlayers = new Set(); // Ölen oyuncular (Set kullanarak duplicate engelle)
    
    for (let i = 0; i < playerArray.length; i++) {
      const p1 = playerArray[i];
      
      // Zaten ölen oyuncuları atla
      if (deadPlayers.has(p1.id)) continue;
      
      for (let j = i + 1; j < playerArray.length; j++) {
        const p2 = playerArray[j];
        
        // Zaten ölen oyuncuları atla
        if (deadPlayers.has(p2.id)) continue;

        if (p1.collidesWith(p2)) {
          // Aynı renk - büyük küçüğü yer
          if (p1.color === p2.color) {
            if (p1.radius > p2.radius * 1.1) {
              p1.grow(3);
              const died = p2.shrink(3);
              if (died) {
                p1.kill();
                deadPlayers.add(p2.id);
                events.push({ type: 'death', x: p2.x, y: p2.y, color: p2.color });
              } else {
                events.push({ type: 'eat', x: p2.x, y: p2.y, color: p2.color });
              }
            } else if (p2.radius > p1.radius * 1.1) {
              p2.grow(3);
              const died = p1.shrink(3);
              if (died) {
                p2.kill();
                deadPlayers.add(p1.id);
                events.push({ type: 'death', x: p1.x, y: p1.y, color: p1.color });
              } else {
                events.push({ type: 'eat', x: p1.x, y: p1.y, color: p1.color });
              }
            }
          }
          // Farklı renk - renk karması
          else {
            if (p1.radius > p2.radius * 1.2) {
              p1.mixColors(p2.color);
              p1.grow(2);
              const died = p2.shrink(5);
              if (died) {
                p1.kill();
                deadPlayers.add(p2.id);
                events.push({ type: 'death', x: p2.x, y: p2.y, color: p2.color });
              } else {
                events.push({ type: 'eat', x: p2.x, y: p2.y, color: p2.color });
              }
            } else if (p2.radius > p1.radius * 1.2) {
              p2.mixColors(p1.color);
              p2.grow(2);
              const died = p1.shrink(5);
              if (died) {
                p2.kill();
                deadPlayers.add(p1.id);
                events.push({ type: 'death', x: p1.x, y: p1.y, color: p1.color });
              } else {
                events.push({ type: 'eat', x: p1.x, y: p1.y, color: p1.color });
              }
            }
          }
        }
      }

      // Yemek toplama (ölü oyuncular yemek toplayamaz)
      if (!deadPlayers.has(playerArray[i].id)) {
        for (let k = this.food.length - 1; k >= 0; k--) {
          const foodItem = this.food[k];
          const p = playerArray[i];
          
          const dx = p.x - foodItem.x;
          const dy = p.y - foodItem.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < p.radius + foodItem.radius) {
            // Aynı renk yemeği yediyse
            if (p.color === foodItem.color) {
              p.grow(1);
            } else {
              // Farklı renk - küçük skor artışı
              p.grow(0.5);
            }
            
            events.push({ type: 'eat', x: foodItem.x, y: foodItem.y, color: foodItem.color });
            
            // Yeni yemek oluştur
            this.food[k] = {
              id: `food_${Date.now()}_${k}`,
              x: Math.random() * this.worldWidth,
              y: Math.random() * this.worldHeight,
              radius: 8,
              color: foodItem.color
            };
          }
        }
      }

      // Power-up toplama (ölü oyuncular power-up toplayamaz)
      if (!deadPlayers.has(playerArray[i].id)) {
        for (let k = this.powerups.length - 1; k >= 0; k--) {
          const powerup = this.powerups[k];
          const p = playerArray[i];
          
          const dx = p.x - powerup.x;
          const dy = p.y - powerup.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < p.radius + powerup.radius) {
            if (powerup.type === 'speed') {
              p.activateSpeedBoost(3000);
              events.push({ type: 'powerup', x: powerup.x, y: powerup.y, powerupType: 'speed' });
            } else if (powerup.type === 'shield') {
              p.activateShield(5000);
              events.push({ type: 'powerup', x: powerup.x, y: powerup.y, powerupType: 'shield' });
            }
            this.powerups.splice(k, 1);
          }
        }
      }
    }

    // Eski power-up'ları temizle
    this.powerups = this.powerups.filter(p => Date.now() - p.createdAt < 15000);

    // Bombaları güncelle
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      bomb.x += bomb.velocityX;
      bomb.y += bomb.velocityY;

      // Sınır dışına çıkan bombaları sil
      if (bomb.x < 0 || bomb.x > this.worldWidth || 
          bomb.y < 0 || bomb.y > this.worldHeight ||
          Date.now() - bomb.createdAt > 3000) {
        this.bombs.splice(i, 1);
        continue;
      }

      // Bomba çarpışmalarını kontrol et
      for (const player of this.players.values()) {
        // Ölü oyuncuları ve bombanın sahibini atla
        if (player.id !== bomb.ownerId && !deadPlayers.has(player.id)) {
          const dx = bomb.x - player.x;
          const dy = bomb.y - player.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < bomb.radius + player.radius) {
            // Bomba isabet etti
            const died = player.shrink(10);
            if (died) {
              deadPlayers.add(player.id);
              events.push({ type: 'death', x: player.x, y: player.y, color: player.color });
            }
            this.bombs.splice(i, 1);
            break;
          }
        }
      }
    }
    
    // Ölen oyuncuları yeniden spawn et (Set'i Array'e çevir)
    Array.from(deadPlayers).forEach(playerId => {
      const player = this.players.get(playerId);
      if (player) {
        this.respawnPlayer(player);
        events.push({ type: 'respawn', playerId: playerId });
      }
    });
    
    return events; // Event'leri döndür
  }

  respawnPlayer(player) {
    // Yeni pozisyon - diğer oyunculardan uzak bir yer seç
    let x, y, tooClose;
    let attempts = 0;
    
    do {
      x = Math.random() * (this.worldWidth - 200) + 100;
      y = Math.random() * (this.worldHeight - 200) + 100;
      tooClose = false;
      attempts++;
      
      // Diğer oyunculardan en az 150 pixel uzak olsun
      for (const p of this.players.values()) {
        if (p.id !== player.id) {
          const dist = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2);
          if (dist < 150) {
            tooClose = true;
            break;
          }
        }
      }
    } while (tooClose && attempts < 20);
    
    player.x = x;
    player.y = y;
    
    // Sıfırla
    player.radius = 20;
    // Botlar için skor cezası daha az
    if (player.isBot) {
      player.score = Math.max(0, player.score - 20);
    } else {
      player.score = Math.max(0, player.score - 50);
    }
    player.velocity.x = 0;
    player.velocity.y = 0;
    player.shield = false;
    player.speedBoost = false;
    player.speed = 3;
    player.bombCooldown = 0;
    
    // Yeni renk
    player.color = player.getRandomColor();
    
    // Death sayacını artır
    player.deaths = (player.deaths || 0) + 1;
  }

  getGameState() {
    // En büyük oyuncuyu bul (Kral)
    let kingId = null;
    let maxRadius = 0;
    
    this.players.forEach(player => {
      if (player.radius > maxRadius) {
        maxRadius = player.radius;
        kingId = player.id;
      }
    });
    
    return {
      players: Array.from(this.players.values()).map(p => ({
        id: p.id,
        nickname: p.nickname,
        x: p.x,
        y: p.y,
        radius: p.radius,
        color: p.color,
        score: p.score,
        bombCooldown: p.bombCooldown,
        skin: p.skin,
        level: p.level,
        xp: p.xp,
        kills: p.kills,
        deaths: p.deaths,
        shield: p.shield,
        speedBoost: p.speedBoost,
        isBot: p.isBot || false,
        team: p.team || null,
        hasFlag: p.hasFlag || false,
        elo: p.elo || null,
        rank: p.rank || null
      })),
      food: this.food,
      bombs: this.bombs,
      powerups: this.powerups,
      kingId: kingId
    };
  }

  getLeaderboard() {
    return Array.from(this.players.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(p => ({
        nickname: p.nickname,
        score: p.score,
        color: p.color
      }));
  }
}

module.exports = GameLogic;
