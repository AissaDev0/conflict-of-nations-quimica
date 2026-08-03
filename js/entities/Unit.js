/* ============================================
   Unit Entity
   Chemical element unit with combat AI.
   ============================================ */

class ElementUnit {
    constructor(scene, x, y, elementData, side, lane) {
        this.scene = scene;
        this.side = side;       // 'player' or 'enemy'
        this.lane = lane || 0;
        this.state = 'MOVING';  // MOVING | FIGHTING | DEAD
        this.target = null;
        this.attackCooldown = 0;

        // ── Copy element stats ─────────────────
        this.symbol   = elementData.symbol;
        this.name     = elementData.name || elementData.symbol;
        this.power    = elementData.power;
        this.speed    = elementData.speed;
        this.cost     = elementData.cost;
        this.hp       = elementData.hp;
        this.maxHp    = elementData.maxHp;
        this.color    = elementData.color;
        this.isCompound = elementData.isCompound || false;
        this.effectType = elementData.effectType || null;

        // ── Create visual container ────────────
        this.container = scene.add.container(x, y);

        // Glow ring (behind)
        this.glow = scene.add.graphics();
        this.glow.fillStyle(this.color, 0.15);
        this.glow.fillCircle(0, 0, this.isCompound ? 28 : 22);
        this.container.add(this.glow);

        // Main circle
        const radius = this.isCompound ? 20 : 16;
        this.circle = scene.add.graphics();
        this.circle.fillStyle(this.color, 0.9);
        this.circle.fillCircle(0, 0, radius);
        this.circle.lineStyle(2, 0xffffff, 0.4);
        this.circle.strokeCircle(0, 0, radius);
        this.container.add(this.circle);

        // Element symbol text
        const fontSize = this.isCompound ? '11px' : '14px';
        this.label = scene.add.text(0, -1, this.symbol, {
            fontFamily: 'Share Tech Mono',
            fontSize: fontSize,
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 2,
        }).setOrigin(0.5);
        this.container.add(this.label);

        // HP bar background
        this.hpBarBg = scene.add.graphics();
        this.hpBarBg.fillStyle(0x000000, 0.6);
        this.hpBarBg.fillRect(-14, -radius - 10, 28, 4);
        this.container.add(this.hpBarBg);

        // HP bar fill
        this.hpBarFill = scene.add.graphics();
        this.container.add(this.hpBarFill);
        this.updateHpBar();

        // Side indicator (subtle arrow direction)
        const arrowDir = side === 'player' ? 1 : -1;
        this.arrow = scene.add.graphics();
        this.arrow.fillStyle(0xffffff, 0.2);
        this.arrow.fillTriangle(
            arrowDir * (radius + 4), 0,
            arrowDir * (radius - 2), -5,
            arrowDir * (radius - 2), 5
        );
        this.container.add(this.arrow);

        // ── Physics body ───────────────────────
        this.hitZone = scene.add.zone(x, y, radius * 2, radius * 2);
        scene.physics.add.existing(this.hitZone);
        this.hitZone.body.setCircle(radius, 0, 0);
        this.hitZone.parentUnit = this;

        // ── Spawn animation ────────────────────
        this.container.setScale(0);
        this.container.setAlpha(0);
        scene.tweens.add({
            targets: this.container,
            scaleX: 1, scaleY: 1,
            alpha: 1,
            duration: 300,
            ease: 'Back.easeOut',
        });

        // Floating animation
        this.floatTween = scene.tweens.add({
            targets: this.container,
            y: y + 3,
            duration: 800 + Math.random() * 400,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
        });

        this.baseY = y;
        this.glowPhase = Math.random() * Math.PI * 2;
    }

    updateHpBar() {
        const radius = this.isCompound ? 20 : 16;
        this.hpBarFill.clear();
        const ratio = Math.max(0, this.hp / this.maxHp);
        const r = Math.round(255 * (1 - ratio));
        const g = Math.round(255 * ratio);
        const color = (r << 16) | (g << 8) | 0;
        this.hpBarFill.fillStyle(color, 1);
        this.hpBarFill.fillRect(-14, -radius - 10, 28 * ratio, 4);
    }

    update(time, delta) {
        if (this.state === 'DEAD') return;

        // Glow pulse
        this.glowPhase += delta * 0.003;
        const glowAlpha = 0.1 + Math.sin(this.glowPhase) * 0.08;
        this.glow.clear();
        this.glow.fillStyle(this.color, glowAlpha);
        this.glow.fillCircle(0, 0, this.isCompound ? 28 : 22);

        if (this.state === 'MOVING') {
            this.move(delta);
        } else if (this.state === 'FIGHTING') {
            this.fight(delta);
        }

        // Sync physics zone with container
        this.hitZone.setPosition(this.container.x, this.baseY);
    }

    move(delta) {
        const direction = this.side === 'player' ? 1 : -1;
        const dx = direction * this.speed * (delta / 1000);
        this.container.x += dx;
    }

    engage(targetUnit) {
        if (this.state !== 'MOVING') return;
        this.state = 'FIGHTING';
        this.target = targetUnit;
    }

    fight(delta) {
        if (!this.target || this.target.state === 'DEAD') {
            this.state = 'MOVING';
            this.target = null;
            return;
        }

        this.attackCooldown -= delta;
        if (this.attackCooldown <= 0) {
            this.attackCooldown = 600; // attack every 600ms
            this.attack(this.target);

            // combat bounce animation
            const dir = this.side === 'player' ? 1 : -1;
            this.scene.tweens.add({
                targets: this.container,
                x: this.container.x + dir * 6,
                duration: 80,
                yoyo: true,
                ease: 'Quad.easeOut',
            });
        }
    }

    attack(target) {
        // Damage varies ±20%
        const variance = 0.8 + Math.random() * 0.4;
        const damage = Math.round(this.power * variance);
        const killed = target.takeDamage(damage);

        // Damage number popup
        this.showDamageNumber(target.container.x, target.container.y - 24, damage);

        // Special effect for compounds
        if (this.isCompound && this.effectType === 'heal') {
            this.healNearbyAllies();
        }

        return killed;
    }

    takeDamage(amount) {
        this.hp -= amount;
        this.updateHpBar();

        // Damage flash
        this.scene.tweens.add({
            targets: this.circle,
            alpha: 0.3,
            duration: 60,
            yoyo: true,
        });

        if (this.hp <= 0) {
            this.die();
            return true;
        }
        return false;
    }

    showDamageNumber(x, y, amount) {
        const dmgText = this.scene.add.text(x, y, `-${amount}`, {
            fontFamily: 'Share Tech Mono',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#ff4444',
            stroke: '#000',
            strokeThickness: 2,
        }).setOrigin(0.5);

        this.scene.tweens.add({
            targets: dmgText,
            y: y - 30,
            alpha: 0,
            duration: 700,
            onComplete: () => dmgText.destroy(),
        });
    }

    healNearbyAllies() {
        // H₂O: heal all friendly units within range
        const allies = this.side === 'player' ? this.scene.playerUnits : this.scene.enemyUnits;
        if (!allies) return;
        allies.forEach(u => {
            if (u === this || u.state === 'DEAD') return;
            const dist = Math.abs(u.container.x - this.container.x);
            if (dist < 100) {
                const heal = Math.round(this.power * 0.3);
                u.hp = Math.min(u.maxHp, u.hp + heal);
                u.updateHpBar();

                // Green heal number
                const healText = this.scene.add.text(u.container.x, u.container.y - 24, `+${heal}`, {
                    fontFamily: 'Share Tech Mono',
                    fontSize: '11px',
                    color: '#44ff44',
                    stroke: '#000',
                    strokeThickness: 2,
                }).setOrigin(0.5);
                this.scene.tweens.add({
                    targets: healText,
                    y: u.container.y - 50,
                    alpha: 0,
                    duration: 700,
                    onComplete: () => healText.destroy(),
                });
            }
        });
    }

    die() {
        this.state = 'DEAD';
        if (this.floatTween) this.floatTween.stop();

        // Death particles
        const particleCount = this.isCompound ? 20 : 12;
        for (let i = 0; i < particleCount; i++) {
            const p = this.scene.add.graphics();
            p.fillStyle(this.color, 0.8);
            p.fillCircle(0, 0, 2 + Math.random() * 3);
            p.setPosition(this.container.x, this.container.y);
            this.scene.tweens.add({
                targets: p,
                x: p.x + (Math.random() - 0.5) * 80,
                y: p.y + (Math.random() - 0.5) * 80,
                alpha: 0,
                duration: 400 + Math.random() * 300,
                onComplete: () => p.destroy(),
            });
        }

        // Explosive effect for H₂ compounds
        if (this.isCompound && this.effectType === 'explode') {
            this.explode();
        }

        // Fade out
        this.scene.tweens.add({
            targets: this.container,
            alpha: 0,
            scaleX: 0.2,
            scaleY: 0.2,
            duration: 250,
            onComplete: () => {
                this.container.destroy();
                this.hitZone.destroy();
            },
        });
    }

    explode() {
        // AoE damage to nearby enemies
        const enemies = this.side === 'player' ? this.scene.enemyUnits : this.scene.playerUnits;
        if (!enemies) return;

        // Explosion ring
        const ring = this.scene.add.graphics();
        ring.lineStyle(3, this.color, 1);
        ring.strokeCircle(0, 0, 10);
        ring.setPosition(this.container.x, this.container.y);
        this.scene.tweens.add({
            targets: ring,
            scaleX: 8, scaleY: 8,
            alpha: 0,
            duration: 500,
            onComplete: () => ring.destroy(),
        });

        enemies.forEach(e => {
            if (e.state === 'DEAD') return;
            const dist = Math.abs(e.container.x - this.container.x);
            if (dist < 120) {
                e.takeDamage(Math.round(this.power * 1.5));
            }
        });

        this.scene.cameras.main.shake(200, 0.01);
    }

    destroy() {
        if (this.floatTween) this.floatTween.stop();
        if (this.container && this.container.active) this.container.destroy();
        if (this.hitZone && this.hitZone.active) this.hitZone.destroy();
    }
}
