/* ============================================
   Soldier Entity
   Animated soldier using sprite sheet frames.
   ============================================ */

class Soldier {
    constructor(scene, x, y, armorId, side) {
        this.scene = scene;
        this.side = side;           // 'player' or 'enemy'
        this.armorId = armorId;
        this.state = 'MOVING';      // MOVING | FIGHTING | DEAD
        this.target = null;
        this.attackCooldown = 0;
        this.direction = side === 'player' ? 'right' : 'left';

        // ── Stats from armor ───────────────────
        const stats = Reactions.getSoldierStats(armorId);
        this.hp = stats.hp;
        this.maxHp = stats.maxHp;
        this.attack = stats.attack;
        this.defense = stats.defense;
        this.speed = stats.speed;
        this.cost = stats.cost;
        this.color = stats.color;

        // ── Sprite offset for this armor ───────
        const armor = Reactions.ARMOR_TYPES[armorId];
        this.spriteOffset = armor.spriteOffset;

        // ── Create sprite ──────────────────────
        const frameKey = this.getFrameKey('walk', 0);
        this.sprite = scene.add.sprite(x, y, 'soldier', frameKey);
        this.sprite.setScale(2.5);
        this.sprite.setOrigin(0.5, 0.7);
        this.sprite.parentSoldier = this;

        // ── HP bar ─────────────────────────────
        this.hpBarBg = scene.add.graphics();
        this.hpBarFill = scene.add.graphics();
        this.updateHpBar();

        // ── Shadow ─────────────────────────────
        this.shadow = scene.add.graphics();
        this.shadow.fillStyle(0x000000, 0.2);
        this.shadow.fillEllipse(0, 0, 20, 8);
        this.shadow.setPosition(x, y + 12);

        // ── Spawn animation ────────────────────
        this.sprite.setScale(0); this.sprite.setAlpha(0);
        scene.tweens.add({
            targets: this.sprite,
            scaleX: 2.5, scaleY: 2.5, alpha: 1,
            duration: 300, ease: 'Back.easeOut',
        });

        // ── Walk animation setup ───────────────
        this.animFrame = 0;
        this.animTimer = 0;

        // ── Physics ────────────────────────────
        this.hitZone = scene.add.zone(x, y, 28, 36);
        scene.physics.add.existing(this.hitZone);
        this.hitZone.parentSoldier = this;
    }

    getFrameKey(anim, frame) {
        // Sprite layout per armor set (24 frames each):
        // Walk down: 0-3, Walk left: 4-7, Walk right: 8-11,
        // Walk up: 12-15, Attack: 16-19, Idle: 20-23
        let baseFrame;
        switch (anim) {
            case 'walk':
                if (this.direction === 'down') baseFrame = 0;
                else if (this.direction === 'left') baseFrame = 4;
                else if (this.direction === 'right') baseFrame = 8;
                else baseFrame = 12; // up
                break;
            case 'attack':
                baseFrame = 16;
                break;
            case 'idle':
                baseFrame = 20;
                break;
            default:
                baseFrame = 8;
        }
        return this.spriteOffset + baseFrame + (frame % 4);
    }

    update(time, delta) {
        if (this.state === 'DEAD') return;

        // Animate
        this.animTimer += delta;
        if (this.animTimer > 180) {
            this.animTimer = 0;
            this.animFrame = (this.animFrame + 1) % 4;
            const anim = this.state === 'FIGHTING' ? 'attack' : 'walk';
            const frameIndex = this.getFrameKey(anim, this.animFrame);
            this.sprite.setFrame(frameIndex);
        }

        if (this.state === 'MOVING') {
            this.move(delta);
        } else if (this.state === 'FIGHTING') {
            this.fight(delta);
        }

        // Sync positions
        this.hitZone.setPosition(this.sprite.x, this.sprite.y);
        this.updateHpBar();
        this.shadow.setPosition(this.sprite.x, this.sprite.y + 12);
    }

    move(delta) {
        const dir = this.side === 'player' ? 1 : -1;
        this.sprite.x += dir * this.speed * (delta / 1000);
    }

    engage(target) {
        if (this.state !== 'MOVING') return;
        this.state = 'FIGHTING';
        this.target = target;
    }

    fight(delta) {
        if (!this.target || this.target.state === 'DEAD') {
            this.state = 'MOVING';
            this.target = null;
            return;
        }

        this.attackCooldown -= delta;
        if (this.attackCooldown <= 0) {
            this.attackCooldown = 700;
            this.doAttack(this.target);

            // Lunge animation
            const dir = this.side === 'player' ? 1 : -1;
            this.scene.tweens.add({
                targets: this.sprite,
                x: this.sprite.x + dir * 5,
                duration: 80, yoyo: true, ease: 'Quad.easeOut',
            });
        }
    }

    doAttack(target) {
        const rawDmg = Math.max(1, this.attack - target.defense * 0.3);
        const variance = 0.8 + Math.random() * 0.4;
        const damage = Math.round(rawDmg * variance);
        target.takeDamage(damage);

        // Damage popup
        const dmg = this.scene.add.text(target.sprite.x, target.sprite.y - 30, `-${damage}`, {
            fontFamily: 'Rajdhani', fontSize: '14px', fontStyle: 'bold',
            color: '#ff4444', stroke: '#000', strokeThickness: 3,
        }).setOrigin(0.5);
        this.scene.tweens.add({
            targets: dmg, y: dmg.y - 25, alpha: 0,
            duration: 600, onComplete: () => dmg.destroy(),
        });
    }

    takeDamage(amount) {
        this.hp -= amount;
        this.updateHpBar();

        // Flash
        this.scene.tweens.add({
            targets: this.sprite, alpha: 0.4,
            duration: 60, yoyo: true,
        });

        if (this.hp <= 0) { this.die(); return true; }
        return false;
    }

    updateHpBar() {
        const x = this.sprite.x, y = this.sprite.y - 22;
        this.hpBarBg.clear();
        this.hpBarBg.fillStyle(0x000000, 0.5);
        this.hpBarBg.fillRect(x - 12, y, 24, 3);
        this.hpBarFill.clear();
        const ratio = Math.max(0, this.hp / this.maxHp);
        const g = Math.round(255 * ratio), r = Math.round(255 * (1 - ratio));
        this.hpBarFill.fillStyle((r << 16) | (g << 8) | 0, 1);
        this.hpBarFill.fillRect(x - 12, y, 24 * ratio, 3);
    }

    die() {
        this.state = 'DEAD';
        // Death particles
        for (let i = 0; i < 8; i++) {
            const p = this.scene.add.graphics();
            p.fillStyle(this.color, 0.7);
            p.fillCircle(0, 0, 2);
            p.setPosition(this.sprite.x, this.sprite.y);
            this.scene.tweens.add({
                targets: p,
                x: p.x + (Math.random() - 0.5) * 60,
                y: p.y + (Math.random() - 0.5) * 40,
                alpha: 0, duration: 400 + Math.random() * 200,
                onComplete: () => p.destroy(),
            });
        }
        // Fade out
        this.scene.tweens.add({
            targets: [this.sprite, this.hpBarBg, this.hpBarFill, this.shadow],
            alpha: 0, duration: 300,
            onComplete: () => this.destroy(),
        });
    }

    destroy() {
        if (this.sprite && this.sprite.active) this.sprite.destroy();
        if (this.hpBarBg) this.hpBarBg.destroy();
        if (this.hpBarFill) this.hpBarFill.destroy();
        if (this.shadow) this.shadow.destroy();
        if (this.hitZone && this.hitZone.active) this.hitZone.destroy();
    }
}
