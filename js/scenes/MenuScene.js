/* ============================================
   Menu Scene — FrontWars Style Overhaul
   Clean, dark navy, neon accents.
   ============================================ */

class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
    }

    create() {
        const { width, height } = this.sys.game.config;
        const cx = width / 2, cy = height / 2;
        this.cameras.main.setBackgroundColor('#0f1525');

        // ── Background Map Silhouette ───────────
        this.drawWorldBg(width, height);

        // ── Title ───────────────────────────────
        const title = this.add.text(cx, height * 0.15, 'FRONTLINE WARS', { // Simpler title like FrontWars
            fontFamily: 'Orbitron', fontSize: '64px', fontStyle: '900',
            color: '#ffffff', stroke: '#00ccff', strokeThickness: 2,
            shadow: { offsetX: 0, offsetY: 0, color: '#00ccff', blur: 20, stroke: true, fill: true }
        }).setOrigin(0.5).setAlpha(0);

        this.tweens.add({ targets: title, alpha: 1, y: height * 0.18, duration: 1000, ease: 'Power2' });

        // ── Main Menu Box (Center) ──────────────
        const boxW = 400, boxH = 340;
        const boxY = cy + 20;

        // Glassmorphism Box
        const box = this.add.graphics();
        box.fillStyle(0x1a2236, 0.8);
        box.fillRoundedRect(cx - boxW/2, boxY - boxH/2, boxW, boxH, 16);
        box.lineStyle(2, 0x00ccff, 0.5); // Neon teal border
        box.strokeRoundedRect(cx - boxW/2, boxY - boxH/2, boxW, boxH, 16);

        // ── Difficulty Selector ─────────────────
        this.selectedDifficulty = 'normal';
        const diffY = boxY - 80;

        this.add.text(cx, diffY - 25, 'DIFFICULTY LEVEL', {
            fontFamily: 'Rajdhani', fontSize: '12px', color: '#8899aa', letterSpacing: 2
        }).setOrigin(0.5);

        const diffs = ['EASY', 'NORMAL', 'HARD'];
        this.diffButtons = [];
        
        diffs.forEach((d, i) => {
            const bx = cx + (i - 1) * 100;
            const btn = this.add.text(bx, diffY + 10, d, {
                fontFamily: 'Orbitron', fontSize: '14px', fontStyle: 'bold',
                color: d === 'NORMAL' ? '#00ffcc' : '#556677',
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            
            if (d === 'NORMAL') {
                this.diffSelector = this.add.graphics();
                this.drawUnderline(this.diffSelector, bx, diffY + 22);
            }

            btn.on('pointerdown', () => {
                this.selectedDifficulty = d.toLowerCase();
                this.diffButtons.forEach(b => b.setColor('#556677'));
                btn.setColor('#00ffcc');
                this.drawUnderline(this.diffSelector, bx, diffY + 22);
            });
            this.diffButtons.push(btn);
        });

        // ── AI Count ────────────────────────────
        this.numAI = 2;
        const aiY = boxY + 20;
        
        this.add.text(cx, aiY - 25, 'OPPONENTS', {
             fontFamily: 'Rajdhani', fontSize: '12px', color: '#8899aa', letterSpacing: 2
        }).setOrigin(0.5);

        const aiCountDisplay = this.add.text(cx, aiY + 10, '2 BOTS', {
            fontFamily: 'Orbitron', fontSize: '24px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);

        const createArrow = (x, dir) => {
            const txt = this.add.text(x, aiY + 10, dir === -1 ? '◀' : '▶', {
                fontSize: '24px', color: '#00ccff'
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            txt.on('pointerdown', () => {
                this.numAI = Phaser.Math.Clamp(this.numAI + dir, 1, 5);
                aiCountDisplay.setText(`${this.numAI} BOTS`);
            });
            return txt;
        };
        createArrow(cx - 80, -1);
        createArrow(cx + 80, 1);

        // ── Play Button (Big, Neon) ─────────────
        const playBtnY = boxY + 100;
        const playBtn = this.add.container(cx, playBtnY);

        const playBg = this.add.graphics();
        const drawPlay = (hover) => {
            playBg.clear();
            playBg.fillStyle(hover ? 0x00ffcc : 0x00ccaa, 1);
            playBg.fillRoundedRect(-120, -25, 240, 50, 25);
            // Glow
            if (hover) {
                playBg.lineStyle(4, 0xccffee, 0.5);
                playBg.strokeRoundedRect(-122, -27, 244, 54, 27);
            }
        };
        drawPlay(false);
        playBtn.add(playBg);

        const playText = this.add.text(0, 0, 'START WAR', {
            fontFamily: 'Orbitron', fontSize: '20px', fontStyle: '900', color: '#0f1525'
        }).setOrigin(0.5);
        playBtn.add(playText);

        const playZone = this.add.zone(cx, playBtnY, 240, 50).setInteractive({ useHandCursor: true });
        playZone.on('pointerover', () => drawPlay(true));
        playZone.on('pointerout', () => drawPlay(false));
        playZone.on('pointerdown', () => {
            this.cameras.main.fadeOut(500, 0, 0, 0);
            this.time.delayedCall(500, () => {
                this.scene.start('WorldMapScene', { 
                    difficulty: this.selectedDifficulty,
                    numAI: this.numAI
                });
            });
        });

        // ── Footer ──────────────────────────────
        const footerY = height - 40;
        const footer = this.add.text(cx, footerY, 'Frontline Wars v2.0 • Data Driven Combat', {
            fontFamily: 'Inter', fontSize: '12px', color: '#334455'
        }).setOrigin(0.5);
    }

    drawUnderline(g, x, y) {
        g.clear();
        g.lineStyle(3, 0x00ffcc, 1);
        g.lineBetween(x - 15, y, x + 15, y);
    }

    drawWorldBg(w, h) {
        const g = this.add.graphics();
        g.fillStyle(0x1a2236, 0.3); // Very subtle map shapes
        // Use abstract shapes to hint at world map
        g.fillCircle(w * 0.2, h * 0.3, 100);
        g.fillCircle(w * 0.8, h * 0.6, 120);
        g.fillRoundedRect(w * 0.4, h * 0.2, 300, 200, 40);
        
        // Grid overlay
        const grid = this.add.graphics();
        grid.lineStyle(1, 0x00ccff, 0.05);
        for(let x=0; x<w; x+=60) grid.lineBetween(x, 0, x, h);
        for(let y=0; y<h; y+=60) grid.lineBetween(0, y, w, y);
    }
}
