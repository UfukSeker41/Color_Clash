class Player {
  constructor(id, nickname, x, y, skin = 'default') {
    this.id = id;
    this.nickname = nickname || `Player${Math.floor(Math.random() * 1000)}`;
    this.x = x;
    this.y = y;
    this.radius = 20;
    this.color = this.getRandomColor();
    this.velocity = { x: 0, y: 0 };
    this.speed = 3;
    this.score = 0;
    this.bombCooldown = 0;
    this.bombCooldownMax = 5000; // 5 saniye
    this.lastBombTime = 0;
    
    // Yeni özellikler
    this.skin = skin;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.deaths = 0;
    this.shield = false;
    this.shieldTime = 0;
    this.speedBoost = false;
    this.speedBoostTime = 0;
    
    // Oyun modu özellikleri
    this.isBot = false; // AI bot mu?
    this.team = null; // 'red' veya 'blue'
    this.hasFlag = false; // CTF modunda bayrak taşıyor mu?
    this.elo = 1000; // Ranked ELO
    this.rank = 'Bronze'; // Ranked rank
    this.gameMode = 'classic';
  }

  getRandomColor() {
    const colors = ['red', 'blue', 'green', 'yellow'];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  // Renk özel yetenekleri
  getColorAbility() {
    const abilities = {
      'red': { name: 'Güç', bonus: 'damage', value: 1.2 },
      'blue': { name: 'Savunma', bonus: 'defense', value: 0.8 },
      'green': { name: 'Hız', bonus: 'speed', value: 1.15 },
      'yellow': { name: 'XP', bonus: 'xp', value: 1.5 },
      'purple': { name: 'Denge', bonus: 'balanced', value: 1.1 },
      'orange': { name: 'Ateş', bonus: 'damage', value: 1.3 },
      'brown': { name: 'Tank', bonus: 'defense', value: 0.7 }
    };
    return abilities[this.color] || abilities['red'];
  }

  // Renk karması mekaniği
  mixColors(eatenColor) {
    const mixMap = {
      'red-blue': 'purple',
      'blue-red': 'purple',
      'yellow-blue': 'green',
      'blue-yellow': 'green',
      'red-yellow': 'orange',
      'yellow-red': 'orange',
      'red-green': 'brown',
      'green-red': 'brown'
    };

    const mixKey = `${this.color}-${eatenColor}`;
    const newColor = mixMap[mixKey];
    
    if (newColor) {
      this.color = newColor;
      return true;
    }
    return false;
  }

  update(keys, worldWidth, worldHeight) {
    // Power-up'ları güncelle
    this.updatePowerups();
    
    // WASD hareketi
    this.velocity.x = 0;
    this.velocity.y = 0;

    if (keys['w'] || keys['W']) this.velocity.y = -this.speed;
    if (keys['s'] || keys['S']) this.velocity.y = this.speed;
    if (keys['a'] || keys['A']) this.velocity.x = -this.speed;
    if (keys['d'] || keys['D']) this.velocity.x = this.speed;

    // Diagonal hareket normalize
    if (this.velocity.x !== 0 && this.velocity.y !== 0) {
      this.velocity.x *= 0.707;
      this.velocity.y *= 0.707;
    }

    // Pozisyon güncelle
    this.x += this.velocity.x;
    this.y += this.velocity.y;

    // Sınır kontrolü
    this.x = Math.max(this.radius, Math.min(worldWidth - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(worldHeight - this.radius, this.y));

    // Cooldown güncelle
    if (this.bombCooldown > 0) {
      this.bombCooldown = Math.max(0, this.bombCooldown - 16); // ~60fps
    }
  }

  updateMouse(targetX, targetY, worldWidth, worldHeight) {
    // Power-up'ları güncelle
    this.updatePowerups();
    
    // Hedefe doğru hareket
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > 5) {
      // Normalize et ve hız uygula
      this.velocity.x = (dx / distance) * this.speed;
      this.velocity.y = (dy / distance) * this.speed;
      
      // Pozisyon güncelle
      this.x += this.velocity.x;
      this.y += this.velocity.y;
    } else {
      this.velocity.x = 0;
      this.velocity.y = 0;
    }

    // Sınır kontrolü
    this.x = Math.max(this.radius, Math.min(worldWidth - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(worldHeight - this.radius, this.y));

    // Cooldown güncelle
    if (this.bombCooldown > 0) {
      this.bombCooldown = Math.max(0, this.bombCooldown - 16);
    }
  }

  grow(amount = 5) {
    const ability = this.getColorAbility();
    
    // XP bonusu
    let xpGain = 5;
    if (ability.bonus === 'xp') {
      xpGain *= ability.value;
    }
    
    this.radius += amount;
    this.score += 10;
    this.xp += xpGain;
    
    // Seviye atlama
    this.checkLevelUp();
    
    // Hız azalması (büyüdükçe yavaşla)
    const baseSpeed = this.speedBoost ? 5 : 3;
    let finalSpeed = Math.max(2, baseSpeed - this.radius * 0.01);
    
    // Hız bonusu
    if (ability.bonus === 'speed') {
      finalSpeed *= ability.value;
    }
    
    this.speed = finalSpeed;
  }

  checkLevelUp() {
    const xpNeeded = this.level * 100;
    if (this.xp >= xpNeeded) {
      this.level++;
      this.xp = 0;
      return true;
    }
    return false;
  }

  activateShield(duration = 5000) {
    this.shield = true;
    this.shieldTime = Date.now() + duration;
  }

  activateSpeedBoost(duration = 3000) {
    this.speedBoost = true;
    this.speedBoostTime = Date.now() + duration;
    this.speed = Math.max(2, 5 - this.radius * 0.01);
  }

  updatePowerups() {
    const now = Date.now();
    
    if (this.shield && now > this.shieldTime) {
      this.shield = false;
    }
    
    if (this.speedBoost && now > this.speedBoostTime) {
      this.speedBoost = false;
      this.speed = Math.max(2, 3 - this.radius * 0.01);
    }
  }

  shrink(amount = 3) {
    if (this.shield) {
      return false; // Kalkan varsa hasar alma
    }
    
    const ability = this.getColorAbility();
    
    // Savunma bonusu
    let damage = amount;
    if (ability.bonus === 'defense') {
      damage *= ability.value;
    }
    
    this.radius = Math.max(10, this.radius - damage);
    this.score = Math.max(0, this.score - 5);
    
    // Çok küçüldüyse ölüm
    if (this.radius <= 10) {
      this.deaths++;
      return true; // Öldü
    }
    return false;
  }

  kill() {
    this.kills++;
    this.xp += 20;
    this.checkLevelUp();
  }

  canShootBomb() {
    const now = Date.now();
    return now - this.lastBombTime >= this.bombCooldownMax;
  }

  shootBomb() {
    if (this.canShootBomb()) {
      this.lastBombTime = Date.now();
      this.bombCooldown = this.bombCooldownMax;
      return true;
    }
    return false;
  }

  // Çarpışma kontrolü
  collidesWith(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < this.radius + other.radius;
  }

  canEat(other) {
    // Aynı renk ve daha büyükse yiyebilir
    if (this.color === other.color && this.radius > other.radius * 1.1) {
      return true;
    }
    return false;
  }
}

module.exports = Player;
