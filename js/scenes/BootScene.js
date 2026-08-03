/* ============================================
   Boot Scene
   Asset generation & splash screen.
   ============================================ */

class BootScene extends Phaser.Scene {
    constructor() {
        super({ key: 'BootScene' });
    }

    preload() {
        // We generate everything with Graphics, no external assets
    }

    create() {
        const { width, height } = this.sys.game.config;
        const cx = width / 2;
        const cy = height / 2;

        // ── Dark background ────────────────────
        this.cameras.main.setBackgroundColor('#050510');

        // ── Molecular grid background ──────────
        const gridGraphics = this.add.graphics();
        gridGraphics.lineStyle(0.5, 0x00ffcc, 0.06);
        for (let x = 0; x < width; x += 40) {
            gridGraphics.lineBetween(x, 0, x, height);
        }
        for (let y = 0; y < height; y += 40) {
            gridGraphics.lineBetween(0, y, width, y);
        }

        // ── Floating atoms ─────────────────────
        const atoms = [];
        for (let i = 0; i < 15; i++) {
            const atom = this.add.graphics();
            const color = [0x00ffcc, 0xff00aa, 0xffd700, 0x4488ff, 0xff4444][Math.floor(Math.random() * 5)];
            atom.fillStyle(color, 0.2 + Math.random() * 0.2);
            atom.fillCircle(0, 0, 3 + Math.random() * 6);
            atom.setPosition(Math.random() * width, Math.random() * height);
            atoms.push(atom);

            this.tweens.add({
                targets: atom,
                x: atom.x + (Math.random() - 0.5) * 200,
                y: atom.y + (Math.random() - 0.5) * 100,
                alpha: 0,
                duration: 3000 + Math.random() * 2000,
                repeat: -1,
                yoyo: true,
                ease: 'Sine.easeInOut',
            });
        }

        // ── Title ──────────────────────────────
        const titleLine1 = this.add.text(cx, cy - 90, 'CHEMISTRY', {
            fontFamily: 'Orbitron',
            fontSize: '52px',
            fontStyle: '900',
            color: '#00ffcc',
            stroke: '#003322',
            strokeThickness: 3,
        }).setOrigin(0.5).setAlpha(0);

        const titleLine2 = this.add.text(cx, cy - 35, 'FRONTWAR', {
            fontFamily: 'Orbitron',
            fontSize: '64px',
            fontStyle: '900',
            color: '#ffffff',
            stroke: '#00ffcc',
            strokeThickness: 2,
        }).setOrigin(0.5).setAlpha(0);

        const subtitle = this.add.text(cx, cy + 30, 'Element Strategy Battlefield', {
            fontFamily: 'Share Tech Mono',
            fontSize: '16px',
            color: '#00ffcc',
            alpha: 0.7,
        }).setOrigin(0.5).setAlpha(0);

        // ── Element icons floating ─────────────
        const elements = ['H', 'Fe', 'Au', 'Na', 'Cl', 'O'];
        const colors = [0x00ffcc, 0x8899bb, 0xffd700, 0xff8800, 0x00ff88, 0xff3333];
        elements.forEach((el, i) => {
            const angle = (i / elements.length) * Math.PI * 2;
            const rx = 160, ry = 50;
            const ex = cx + Math.cos(angle) * rx;
            const ey = cy + 100 + Math.sin(angle) * ry;

            const g = this.add.graphics();
            g.fillStyle(colors[i], 0.6);
            g.fillCircle(0, 0, 14);
            g.lineStyle(1, 0xffffff, 0.3);
            g.strokeCircle(0, 0, 14);
            g.setPosition(ex, ey);
            g.setAlpha(0);

            const lbl = this.add.text(ex, ey - 1, el, {
                fontFamily: 'Share Tech Mono',
                fontSize: '12px',
                fontStyle: 'bold',
                color: '#ffffff',
            }).setOrigin(0.5).setAlpha(0);

            // Orbit animation
            this.tweens.add({
                targets: [g, lbl],
                alpha: 0.8,
                delay: 800 + i * 150,
                duration: 500,
            });

            this.tweens.add({
                targets: [g, lbl],
                x: { value: `+=${Math.cos(angle + Math.PI / 4) * 20}`, duration: 2000 },
                y: { value: `+=${Math.sin(angle + Math.PI / 4) * 10}`, duration: 2000 },
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut',
            });
        });

        // ── Loading bar ────────────────────────
        const barWidth = 300;
        const barHeight = 6;
        const barX = cx - barWidth / 2;
        const barY = cy + 180;

        const barBg = this.add.graphics();
        barBg.fillStyle(0x222244, 0.8);
        barBg.fillRoundedRect(barX, barY, barWidth, barHeight, 3);

        const barFill = this.add.graphics();
        const loadingText = this.add.text(cx, barY + 20, 'Initializing molecular engine...', {
            fontFamily: 'Share Tech Mono',
            fontSize: '12px',
            color: '#00ffcc',
            alpha: 0.6,
        }).setOrigin(0.5);

        // ── Animate entrance ───────────────────
        this.tweens.add({
            targets: titleLine1,
            alpha: 1, y: cy - 80,
            duration: 800,
            delay: 200,
            ease: 'Expo.easeOut',
        });

        this.tweens.add({
            targets: titleLine2,
            alpha: 1, y: cy - 25,
            duration: 800,
            delay: 400,
            ease: 'Expo.easeOut',
        });

        this.tweens.add({
            targets: subtitle,
            alpha: 0.7, y: cy + 30,
            duration: 600,
            delay: 700,
        });

        // ── Fake loading progress ──────────────
        const messages = [
            'Initializing molecular engine...',
            'Loading periodic table...',
            'Calibrating electronegativity sensors...',
            'Charging ion cannons...',
            'Synthesizing compound database...',
            'READY.',
        ];

        let progress = 0;
        this.time.addEvent({
            delay: 400,
            repeat: messages.length - 1,
            callback: () => {
                progress++;
                const ratio = progress / messages.length;
                barFill.clear();
                barFill.fillStyle(0x00ffcc, 1);
                barFill.fillRoundedRect(barX, barY, barWidth * ratio, barHeight, 3);
                loadingText.setText(messages[Math.min(progress, messages.length - 1)]);

                if (progress >= messages.length) {
                    // Flash and transition
                    this.time.delayedCall(600, () => {
                        this.cameras.main.fadeOut(500, 0, 0, 0);
                        this.time.delayedCall(500, () => {
                            this.scene.start('BattleScene');
                            this.scene.start('UIScene');
                        });
                    });
                }
            }
        });

        // ── "Click to skip" ────────────────────
        const skipText = this.add.text(cx, height - 30, '[ CLICK TO SKIP ]', {
            fontFamily: 'Share Tech Mono',
            fontSize: '11px',
            color: '#555577',
        }).setOrigin(0.5).setInteractive();

        this.tweens.add({
            targets: skipText,
            alpha: 0.3,
            duration: 800,
            yoyo: true,
            repeat: -1,
        });

        skipText.on('pointerdown', () => {
            this.cameras.main.fadeOut(300, 0, 0, 0);
            this.time.delayedCall(300, () => {
                this.scene.start('BattleScene');
                this.scene.start('UIScene');
            });
        });
    }
}
