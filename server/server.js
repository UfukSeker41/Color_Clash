const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');
const GameLogic = require('./game-logic');

const app = express();
const server = http.createServer(app);
const io = socketIO(server);

const PORT = process.env.PORT || 3000;

// Static dosyalar
app.use(express.static(path.join(__dirname, '../client')));

// Oyun motoru
const game = new GameLogic();

// AI Bot sistemi
function spawnAIBot() {
  const botNames = ['Bot_Alpha', 'Bot_Beta', 'Bot_Gamma', 'Bot_Delta', 'Bot_Omega', 'Bot_Zeta', 'Bot_Sigma'];
  const botId = `bot_${Date.now()}_${Math.random()}`;
  const botName = botNames[Math.floor(Math.random() * botNames.length)] + Math.floor(Math.random() * 100);
  const botSkin = ['default', 'star', 'heart', 'fire'][Math.floor(Math.random() * 4)];
  
  const bot = game.addPlayer(botId, botName, botSkin);
  bot.isBot = true;
  
  return bot;
}

// AI Bot hareket AI'ı
function updateBots() {
  const players = Array.from(game.players.values());
  const bots = players.filter(p => p.isBot);
  
  bots.forEach(bot => {
    // Basit AI: En yakın yemi veya küçük oyuncuyu hedefle
    let target = null;
    let minDist = Infinity;
    
    // Yemlere bak
    game.food.forEach(f => {
      const dist = Math.sqrt((f.x - bot.x) ** 2 + (f.y - bot.y) ** 2);
      if (dist < minDist && dist < 300) {
        minDist = dist;
        target = { x: f.x, y: f.y };
      }
    });
    
    // Küçük oyunculara bak
    players.forEach(p => {
      if (p.id !== bot.id && !p.isBot && p.radius < bot.radius * 0.8) {
        const dist = Math.sqrt((p.x - bot.x) ** 2 + (p.y - bot.y) ** 2);
        if (dist < minDist && dist < 400) {
          minDist = dist;
          target = { x: p.x, y: p.y };
        }
      }
    });
    
    // Büyük oyunculardan kaç
    players.forEach(p => {
      if (p.id !== bot.id && p.radius > bot.radius * 1.2) {
        const dist = Math.sqrt((p.x - bot.x) ** 2 + (p.y - bot.y) ** 2);
        if (dist < 200) {
          // Kaç!
          const angle = Math.atan2(bot.y - p.y, bot.x - p.x);
          target = {
            x: bot.x + Math.cos(angle) * 300,
            y: bot.y + Math.sin(angle) * 300
          };
        }
      }
    });
    
    // Hedef varsa hareket et
    if (target) {
      bot.updateMouse(target.x, target.y, game.worldWidth, game.worldHeight);
    } else {
      // Hedef yoksa rastgele dolaş
      if (Math.random() < 0.02) { // %2 şansla yeni hedef seç
        target = {
          x: Math.random() * game.worldWidth,
          y: Math.random() * game.worldHeight
        };
        bot.updateMouse(target.x, target.y, game.worldWidth, game.worldHeight);
      }
    }
    
    // Rastgele bomba at
    if (Math.random() < 0.01 && bot.bombCooldown === 0) {
      game.shootBomb(bot.id);
    }
    
    // Bot güncelleme (her frame hareket eder)
    bot.x += bot.velocity.x;
    bot.y += bot.velocity.y;
    
    // Sınır kontrolü
    bot.x = Math.max(bot.radius, Math.min(game.worldWidth - bot.radius, bot.x));
    bot.y = Math.max(bot.radius, Math.min(game.worldHeight - bot.radius, bot.y));
    
    // Cooldown güncelle
    if (bot.bombCooldown > 0) {
      bot.bombCooldown = Math.max(0, bot.bombCooldown - 1);
    }
    
    // Power-up sürelerini güncelle
    bot.updatePowerups();
  });
}

// Bot spawn timer (practice modunda)
let botSpawnInterval = null;

// Oyun döngüsü (60 FPS)
setInterval(() => {
  updateBots(); // AI botları güncelle
  const events = game.update();
  io.emit('gameState', game.getGameState());
  
  // Event'leri gönder (parçacık efektleri için)
  if (events && events.length > 0) {
    io.emit('gameEvents', events);
  }
}, 1000 / 60);

// Leaderboard güncelleme (her saniye)
setInterval(() => {
  io.emit('leaderboard', game.getLeaderboard());
}, 1000);

// Socket.io bağlantıları
io.on('connection', (socket) => {
  console.log(`🎮 Yeni oyuncu bağlandı: ${socket.id}`);

  socket.on('joinGame', (data) => {
    const nickname = data.nickname || 'Player';
    const skin = data.skin || 'default';
    const mode = data.mode || 'classic';
    const player = game.addPlayer(socket.id, nickname, skin);
    
    // Oyun moduna göre özel ayarlar
    if (mode === 'practice') {
      // Practice modunda bot spawn başlat
      const botCount = Array.from(game.players.values()).filter(p => p.isBot).length;
      
      // İlk girişte 8 bot spawn et
      if (botCount < 8) {
        for (let i = botCount; i < 8; i++) {
          spawnAIBot();
        }
      }
      
      // Her 20 saniyede yeni bot ekle (sadece ilk kez)
      if (!botSpawnInterval) {
        botSpawnInterval = setInterval(() => {
          const currentBotCount = Array.from(game.players.values()).filter(p => p.isBot).length;
          if (currentBotCount < 12) {
            spawnAIBot();
            console.log(`🤖 Yeni bot spawn oldu. Toplam bot: ${currentBotCount + 1}`);
          }
        }, 20000);
      }
    } else if (mode === 'team') {
      // Takım modunda takım ata (kırmızı veya mavi)
      const teams = ['red', 'blue'];
      const teamCounts = { red: 0, blue: 0 };
      
      game.players.forEach(p => {
        if (p.team) teamCounts[p.team]++;
      });
      
      player.team = teamCounts.red <= teamCounts.blue ? 'red' : 'blue';
      player.color = player.team; // Takım rengi
    } else if (mode === 'ctf') {
      // CTF modunda bayrak sistemi
      player.team = Math.random() < 0.5 ? 'red' : 'blue';
      player.hasFlag = false;
    } else if (mode === 'ranked') {
      // Ranked modunda ELO sistemi
      player.elo = 1000; // Başlangıç ELO
      player.rank = 'Bronze';
    }
    
    player.gameMode = mode;
    
    socket.emit('playerJoined', {
      playerId: socket.id,
      player: {
        id: player.id,
        nickname: player.nickname,
        x: player.x,
        y: player.y,
        radius: player.radius,
        color: player.color,
        score: player.score,
        skin: player.skin,
        level: player.level,
        xp: player.xp,
        kills: player.kills,
        deaths: player.deaths
      },
      worldSize: {
        width: game.worldWidth,
        height: game.worldHeight
      }
    });

    io.emit('playerCount', game.players.size);
    console.log(`✅ ${nickname} oyuna katıldı! (${game.players.size} oyuncu)`);
  });

  socket.on('playerMove', (moveData) => {
    game.updatePlayer(socket.id, moveData);
  });

  socket.on('shootBomb', () => {
    const bomb = game.shootBomb(socket.id);
    if (bomb) {
      io.emit('bombCreated', bomb);
    }
  });
  
  socket.on('chatMessage', (message) => {
    const player = game.getPlayer(socket.id);
    if (player && message && message.length <= 100) {
      io.emit('chatMessage', {
        nickname: player.nickname,
        message: message,
        type: 'player'
      });
    }
  });
  
  socket.on('questCompleted', (data) => {
    const player = game.getPlayer(socket.id);
    if (player) {
      player.xp += data.reward;
      player.checkLevelUp();
    }
  });

  socket.on('disconnect', () => {
    game.removePlayer(socket.id);
    io.emit('playerCount', game.players.size);
    console.log(`👋 Oyuncu ayrıldı: ${socket.id} (${game.players.size} oyuncu)`);
  });
});

server.listen(PORT, () => {
  console.log(`
🎯 Color Clash Server Başlatıldı!
🌐 Server: http://localhost:${PORT}
🎮 Oyun hazır!
  `);
});
