/* ============================================
   AI Controller — Territory & Battle AI
   ============================================ */

class AIController {
    constructor(scene) {
        this.scene = scene;
        this.spawnTimer = 0;
        this.spawnInterval = 2500;
        this.waveNumber = 0;
        this.difficulty = 1;

        this.armorPool = ['iron'];
    }

    setDifficulty(level) {
        this.difficulty = level;
        this.spawnInterval = Math.max(800, 2500 - level * 300);

        if (level >= 2) this.armorPool = ['iron', 'carbon'];
        if (level >= 3) this.armorPool = ['iron', 'carbon', 'crystal'];
        if (level >= 4) this.armorPool = ['iron', 'carbon', 'crystal', 'gold'];
    }

    update(time, delta) {
        if (this.scene.gameOver) return;

        this.spawnTimer += delta;

        if (this.spawnTimer >= this.spawnInterval) {
            this.spawnTimer = 0;
            this.waveNumber++;

            const armorId = this.armorPool[Math.floor(Math.random() * this.armorPool.length)];
            this.spawnUnit(armorId);

            // Double spawn at higher difficulty
            if (this.difficulty >= 3 && Math.random() < 0.25) {
                this.scene.time.delayedCall(300, () => {
                    const a2 = this.armorPool[Math.floor(Math.random() * this.armorPool.length)];
                    this.spawnUnit(a2);
                });
            }
        }
    }

    spawnUnit(armorId) {
        if (this.scene.gameOver) return;
        this.scene.spawnEnemySoldier(armorId);
    }
}
