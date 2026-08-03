/* ============================================
   Base Entity — Territory Base Building
   ============================================ */

class BaseBuilding {
    constructor(scene, x, y, side, config = {}) {
        this.scene = scene;
        this.side = side;
        this.maxHp = config.maxHp || 400;
        this.hp = this.maxHp;

        // ── Visual ─────────────────────────────
        this.container = scene.add.container(x, y);

        const bw = 60, bh = 90;
        const baseColor = side === 'player' ? 0x00aaff : 0xff3344;
        const darkColor = side === 'player' ? 0x004466 : 0x661122;

        this.body = scene.add.graphics();
        // Tower
        this.body.fillStyle(darkColor, 1);
        this.body.fillRect(-bw / 2, -bh / 2, bw, bh);
        this.body.fillStyle(baseColor, 0.5);
        this.body.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
        // Windows
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 2; c++) {
                this.body.fillStyle(0xffffff, 0.2 + Math.random() * 0.3);
                this.body.fillRect(-bw / 2 + 8 + c * 26, -bh / 2 + 10 + r * 26, 18, 12);
            }
        }
        // Flag
        this.body.lineStyle(2, baseColor, 0.8);
        this.body.lineBetween(0, -bh / 2, 0, -bh / 2 - 25);
        this.body.fillStyle(baseColor, 1);
        this.body.fillTriangle(0, -bh / 2 - 25, 0, -bh / 2 - 15, (side === 'player' ? 12 : -12), -bh / 2 - 20);
        this.container.add(this.body);

        // Label
        const lbl = scene.add.text(0, bh / 2 + 8,
            side === 'player' ? '🏠 YOUR BASE' : '💀 ENEMY', {
            fontFamily: 'Rajdhani', fontSize: '10px', fontStyle: 'bold',
            color: side === 'player' ? '#00ccff' : '#ff4466',
        }).setOrigin(0.5);
        this.container.add(lbl);

        // HP bar
        this.hpBarBg = scene.add.graphics();
        this.hpBarBg.fillStyle(0x222233, 0.8);
        this.hpBarBg.fillRect(-35, -bh / 2 - 12, 70, 6);
        this.container.add(this.hpBarBg);
        this.hpBar = scene.add.graphics();
        this.container.add(this.hpBar);
        this.updateHealthBar();

        // Physics
        this.hitZone = scene.add.zone(x, y, bw, bh);
        scene.physics.add.existing(this.hitZone, true);
        this.hitZone.parentBase = this;
    }

    updateHealthBar() {
        this.hpBar.clear();
        const ratio = Math.max(0, this.hp / this.maxHp);
        const g = Math.round(255 * ratio), r = Math.round(255 * (1 - ratio));
        this.hpBar.fillStyle((r << 16) | (g << 8) | 0, 1);
        this.hpBar.fillRect(-35, -45 - 12, 70 * ratio, 6);
    }

    takeDamage(amount) {
        this.hp -= amount;
        if (this.hp < 0) this.hp = 0;
        this.updateHealthBar();
        this.scene.cameras.main.shake(80, 0.004);
        this.scene.tweens.add({
            targets: this.container, alpha: 0.5,
            duration: 60, yoyo: true,
        });
        return this.hp <= 0;
    }

    isDestroyed() { return this.hp <= 0; }
}
