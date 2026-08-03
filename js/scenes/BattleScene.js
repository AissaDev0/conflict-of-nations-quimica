/* ============================================
   BattleScene — Combat visualization
   Shows animated replay of deterministic
   combat result from CombatResolver.
   ============================================ */

class BattleScene extends Phaser.Scene {
    constructor() {
        super({ key: 'BattleScene' });
    }

    init(data) {
        this.combatResult = data.combatResult;
        this.onComplete = data.onComplete;
    }

    create() {
        const { width, height } = this.sys.game.config;
        this.cameras.main.setBackgroundColor('#080816');

        // ── Background overlay ──────────────────
        const bg = this.add.graphics();
        bg.fillStyle(0x080816, 1);
        bg.fillRect(0, 0, width, height);

        // Grid lines
        for (let x = 0; x < width; x += 20) {
            bg.lineStyle(0.5, 0x112233, 0.1);
            bg.lineBetween(x, 0, x, height);
        }
        for (let y = 0; y < height; y += 20) {
            bg.lineStyle(0.5, 0x112233, 0.1);
            bg.lineBetween(0, y, width, y);
        }

        const result = this.combatResult;
        if (!result) {
            this.finishBattle();
            return;
        }

        // ── Battle header ───────────────────────
        const headerText = result.attackerWins ? '⚔️ VICTORY ⚔️' : '💀 DEFEAT 💀';
        const headerColor = result.attackerWins ? '#00ffcc' : '#ff4444';

        this.add.text(width / 2, 20, 'BATTLE REPORT', {
            fontFamily: 'Orbitron', fontSize: '20px', fontStyle: '900', color: '#556677',
        }).setOrigin(0.5);

        const titleText = this.add.text(width / 2, 55, headerText, {
            fontFamily: 'Orbitron', fontSize: '28px', fontStyle: '900', color: headerColor,
            stroke: '#000', strokeThickness: 4,
        }).setOrigin(0.5).setAlpha(0);

        this.tweens.add({
            targets: titleText, alpha: 1, scaleX: 1.1, scaleY: 1.1,
            duration: 600, ease: 'Bounce.easeOut',
        });

        // ── Battle stats ────────────────────────
        const statsY = 100;

        // Attacker side
        this.add.text(width * 0.25, statsY, 'ATTACKER', {
            fontFamily: 'Orbitron', fontSize: '11px', fontStyle: 'bold', color: '#00ccff',
        }).setOrigin(0.5);

        // Defender side
        this.add.text(width * 0.75, statsY, 'DEFENDER', {
            fontFamily: 'Orbitron', fontSize: '11px', fontStyle: 'bold', color: '#ff6666',
        }).setOrigin(0.5);

        // VS
        this.add.text(width / 2, statsY, 'VS', {
            fontFamily: 'Orbitron', fontSize: '16px', fontStyle: '900', color: '#333',
        }).setOrigin(0.5);

        // Unit counts
        const atkTotal = result.attackerSurvivors.length + result.attackerLosses;
        const defTotal = (result.defenderSurvivors.length || 0) + result.defenderLosses;

        this.add.text(width * 0.25, statsY + 30, `${atkTotal} units`, {
            fontFamily: 'Share Tech Mono', fontSize: '14px', color: '#88aacc',
        }).setOrigin(0.5);

        this.add.text(width * 0.75, statsY + 30, `${defTotal} units`, {
            fontFamily: 'Share Tech Mono', fontSize: '14px', color: '#cc8888',
        }).setOrigin(0.5);

        // Casualties
        this.add.text(width * 0.25, statsY + 55, `💀 ${result.attackerLosses} lost`, {
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#ff4444',
        }).setOrigin(0.5);

        this.add.text(width * 0.75, statsY + 55, `💀 ${result.defenderLosses} lost`, {
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#ff4444',
        }).setOrigin(0.5);

        // Survivors
        this.add.text(width * 0.25, statsY + 80, `✅ ${result.attackerSurvivors.length} survived`, {
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#44cc44',
        }).setOrigin(0.5);

        this.add.text(width * 0.75, statsY + 80, `✅ ${result.defenderSurvivors.length || 0} survived`, {
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#44cc44',
        }).setOrigin(0.5);

        // ── Round-by-round replay ───────────────
        this.add.text(width / 2, statsY + 120, `⏱ ${result.rounds} rounds of combat`, {
            fontFamily: 'Share Tech Mono', fontSize: '11px', color: '#556677',
        }).setOrigin(0.5);

        // ── Animated battle visualization ───────
        this.createBattleAnimation(width, height, result);

        // ── Continue button ─────────────────────
        const continueBtn = this.add.text(width / 2, height - 40, '▶ CONTINUE', {
            fontFamily: 'Orbitron', fontSize: '14px', fontStyle: 'bold', color: '#00ffcc',
            backgroundColor: '#0a2a2a', padding: { x: 20, y: 10 },
        }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setAlpha(0);

        this.tweens.add({
            targets: continueBtn, alpha: 1,
            delay: 1500, duration: 500,
        });

        continueBtn.on('pointerdown', () => this.finishBattle());
        continueBtn.on('pointerover', () => continueBtn.setColor('#ffffff'));
        continueBtn.on('pointerout', () => continueBtn.setColor('#00ffcc'));
    }

    createBattleAnimation(width, height, result) {
        const battleY = height * 0.6;
        const atkX = width * 0.15;
        const defX = width * 0.85;

        // Create unit icons for each side
        const atkTotal = result.attackerSurvivors.length + result.attackerLosses;
        const defTotal = (result.defenderSurvivors?.length || 0) + result.defenderLosses;

        const atkUnits = [];
        const defUnits = [];

        // Place attacker units
        for (let i = 0; i < Math.min(atkTotal, 15); i++) {
            const x = atkX + (i % 5) * 22;
            const y = battleY + Math.floor(i / 5) * 22;
            const g = this.add.graphics();
            g.fillStyle(0x00ccff, 0.8);
            g.fillCircle(x, y, 6);
            g.fillStyle(0x00ffcc, 1);
            g.fillCircle(x, y, 3);
            atkUnits.push({ g, destroyed: i >= result.attackerSurvivors.length });
        }

        // Place defender units
        for (let i = 0; i < Math.min(defTotal, 15); i++) {
            const x = defX - (i % 5) * 22;
            const y = battleY + Math.floor(i / 5) * 22;
            const g = this.add.graphics();
            g.fillStyle(0xff4444, 0.8);
            g.fillCircle(x, y, 6);
            g.fillStyle(0xff8888, 1);
            g.fillCircle(x, y, 3);
            defUnits.push({ g, destroyed: i >= (result.defenderSurvivors?.length || 0) });
        }

        // Animate destruction over time
        let delay = 400;
        const allUnits = [...atkUnits.filter(u => u.destroyed), ...defUnits.filter(u => u.destroyed)];
        // Shuffle for dramatic effect
        for (let i = allUnits.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [allUnits[i], allUnits[j]] = [allUnits[j], allUnits[i]];
        }

        allUnits.forEach(u => {
            this.time.delayedCall(delay, () => {
                this.tweens.add({
                    targets: u.g, alpha: 0, scaleX: 2, scaleY: 2,
                    duration: 300, ease: 'Expo.easeOut',
                    onComplete: () => u.g.destroy(),
                });

                // Explosion effect
                const explosion = this.add.text(u.g.x || 0, u.g.y || 0, '💥', {
                    fontSize: '16px',
                }).setOrigin(0.5);
                this.tweens.add({
                    targets: explosion, alpha: 0, y: (u.g.y || 0) - 20,
                    duration: 400,
                    onComplete: () => explosion.destroy(),
                });
            });
            delay += 120;
        });

        // Middle clash effect
        this.time.delayedCall(200, () => {
            const clash = this.add.text(width / 2, battleY + 10, '⚔', {
                fontSize: '24px', 
            }).setOrigin(0.5).setAlpha(0);
            this.tweens.add({
                targets: clash, alpha: 1, scaleX: 1.5, scaleY: 1.5,
                duration: 300, yoyo: true, repeat: 2,
            });
        });
    }

    finishBattle() {
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.time.delayedCall(300, () => {
            if (this.onComplete) this.onComplete();
        });
    }
}
