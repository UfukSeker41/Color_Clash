# 🎯 Color Clash - Real-time Multiplayer

## Basit, Eğlenceli, Bağımlılık Yapan!

**Konsept:** Oyuncular bir arenada renkli toplar olarak dolaşır. Aynı renktekileri yiyerek büyürsünüz, farklı renktekiler sizi yer!

### 🎮 Oynanış

1. Oyuna gir → Rastgele bir renk al (Kırmızı/Mavi/Yeşil/Sarı)
2. **WASD** veya **MOUSE** ile hareket et
   - **Klavye:** WASD tuşları
   - **Mouse:** Sol tık + sürükle
3. Senle aynı renkteki küçük topları ye → Büyü
4. Senden büyük ve farklı renktekilerden kaç!
5. **SPACE** veya **SAĞ TIK** ile "renk bomba" at (cooldown var)
6. **⚡ Sarı power-up'ı topla** - Hız boost!
7. **🛡️ Mavi power-up'ı topla** - Kalkan!
8. **XP kazan, seviye atla** - Daha güçlü ol!
9. En büyük top kazanır!

### ✨ Benzersiz Twist: "Renk Karması"

- **Kırmızı + Mavi yer = Mor olur**
- **Sarı + Mavi yer = Yeşil olur**
- **Farklı renkler yiyerek renk değiştirip avantaj sağla!**

## 🚀 Kurulum

```bash
# Bağımlılıkları yükle
npm install

# Sunucuyu başlat
npm start

# Geliştirme modu (auto-reload)
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini aç ve oyna!

## 🎯 Özellikler

✅ **Gerçek zamanlı multiplayer** (4-10 oyuncu)  
✅ **Dual kontrol sistemi** - WASD veya Mouse  
✅ **Basit canvas grafikleri**  
✅ **Renk karması mekaniği**  
✅ **Leaderboard** (en büyük 5 oyuncu)  
✅ **Responsive tasarım**  
✅ **Nickname sistemi**  
✅ **Parçacık efektleri** - Yeme/ölme animasyonları  
✅ **Ses efektleri** - Yeme, bomba, ölme sesleri  
✅ **Ölüm animasyonu** - Öldüğünde patlama efekti  
✅ **Hız Boost Power-up** (⚡) - 3 sn geçici hızlanma  
✅ **Kalkan Power-up** (🛡️) - 5 sn hasar engelleme  
✅ **İstatistikler** - Toplam ölüm, öldürme sayısı  
✅ **Skin sistemi** - 4 farklı karakter görünümü  
✅ **Seviye sistemi** - XP kazanıp level atlama  

## 🎨 Teknoloji Stack

- **Frontend:** HTML5 Canvas, Pure JavaScript, Socket.io-client
- **Backend:** Node.js, Express, Socket.io
- **Database:** Memory-based (no database required)

## 📝 Lisans

MIT
