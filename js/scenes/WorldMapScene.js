/* ============================================
   WorldMapScene — FrontWars Style Overhaul
   Dark navy theme, bottom-bar HUD, neon accents.
   ============================================ */

class WorldMapScene extends Phaser.Scene {
    constructor() {
        super({ key: 'WorldMapScene' });
    }

    init(data) {
        this.setupData = data || {};
    }

    async create() {
        const { width, height } = this.sys.game.config;
        this.cameras.main.setBackgroundColor('#0f1525');
        this.cameras.main.fadeIn(600, 0, 0, 0);

        // Generate particle texture (simple flare)
        if (!this.textures.exists('flare')) {
            const p = this.make.graphics({x: 0, y: 0, add: false});
            p.fillStyle(0xffffff, 1);
            p.fillCircle(4, 4, 4);
            p.generateTexture('flare', 8, 8);
        }
        


        // ── Initialize core managers ────────────
        this.gameState = new GameState();
        await this.gameState.loadConfigs();

        this.terrMgr = new TerritoryManager(this.gameState);
        this.ecoMgr = new EconomyManager(this.gameState);
        this.conMgr = new ConstructionManager(this.gameState, this.terrMgr, this.ecoMgr);
        this.milMgr = new MilitaryManager(this.gameState, this.ecoMgr);
        this.combatRes = new CombatResolver(this.gameState);
        this.ai = new AIPlayer(this.gameState, this.terrMgr, this.ecoMgr, this.conMgr, this.milMgr, this.combatRes);
        this.turnEngine = new TurnEngine(this.gameState, this.terrMgr, this.ecoMgr, this.conMgr, this.milMgr, this.combatRes, this.ai);

        // ── Load or new game ────────────────────
        if (this.setupData.loadSave) {
            const loaded = this.gameState.load('autosave');
            if (!loaded) this.setupData.loadSave = false;
        }

        if (!this.setupData.loadSave && this.gameState.phase === 'SETUP') {
            this.gamePhase = 'PICK_CAPITAL';
        } else {
            this.gamePhase = 'PLAYING';
        }

        // ── Draw map ──────────────
        this.mapContainer = this.add.container(0, 0);
        this.territoryGraphics = {};
        this.drawConnectionLines();

        if (this.gameState.phase === 'PLAYING') {
            this.drawAllTerritories();
        } else {
            this.drawSetupTerritories();
        }

        // ── HUD (FrontWars Style) ────────────────
        this.createBottomHUD(width, height);

        // ── Status message ──────────────────────
        const statusMsg = this.gamePhase === 'PICK_CAPITAL'
            ? '📍 Select your Headquarters'
            : 'Ready for orders, Commander.';
        this.statusText = this.add.text(width / 2, height - 80, statusMsg, {
            fontFamily: 'Share Tech Mono', fontSize: '14px', color: '#00ffcc',
            backgroundColor: '#0f1525CC', padding: { x: 12, y: 6 },
        }).setOrigin(0.5).setDepth(50);

        // ── Selected territory ──────────────────
        this.selectedTerritory = null;

        // ── Event listeners ─────────────────────
        this.gameState.on('territoryCapture', (data) => this.onTerritoryCapture(data));
        this.gameState.on('victory', (data) => this.showVictory(data));
        this.gameState.on('defeat', () => this.showDefeat());
        this.gameState.on('turnEnd', (report) => this.onTurnEnd(report));

        // ── Right-side panel (now floating) ─────
        this.createTerritoryPanel(width, height);
    }

    // ── Draw connection lines ──────────────────
    drawConnectionLines() {
        const g = this.add.graphics().setDepth(1);
        const data = this.gameState.config.territoriesData;
        const { width, height } = this.sys.game.config;
        const drawn = new Set();

        data.territories.forEach(td => {
            td.adj.forEach(adjId => {
                const key = [td.id, adjId].sort().join('-');
                if (drawn.has(key)) return;
                drawn.add(key);

                const adj = data.territories.find(t => t.id === adjId);
                if (!adj) return;

                // Subtle dotted lines
                g.lineStyle(1.5, 0x1e2a44, 0.4); // Dark blue-grey
                g.lineBetween(
                    td.cx * width, td.cy * height,
                    adj.cx * width, adj.cy * height
                );
            });
        });
        this.mapContainer.add(g);
    }

    // ── Draw setup territories (Capital pick) ──
    drawSetupTerritories() {
        const { width, height } = this.sys.game.config;
        const data = this.gameState.config.territoriesData;

        data.territories.forEach(td => {
            const x = td.cx * width, y = td.cy * height;
            const container = this.add.container(x, y).setDepth(10);

            // Node style: "Empty Command Center" look
            const g = this.add.graphics();
            const radius = 18;
            
            g.fillStyle(0x0f1525, 1); // Dark bg
            g.fillCircle(0, 0, radius);
            g.lineStyle(2, 0x334455, 1); // Grey border
            g.strokeCircle(0, 0, radius);

            container.add(g);

            // Icon
            const icon = this.add.text(0, 0, '⚡', { fontSize: '14px' }).setOrigin(0.5);
            container.add(icon);

            // Name label (floating above)
            const label = this.add.text(0, -24, td.name.toUpperCase(), {
                fontFamily: 'Orbitron', fontSize: '10px', color: '#556677',
            }).setOrigin(0.5);
            container.add(label);

            // Interactions
            const zone = this.add.zone(x, y, radius * 2.5, radius * 2.5).setInteractive({ useHandCursor: true });
            
            zone.on('pointerdown', () => this.onSetupTerritoryClick(td));
            zone.on('pointerover', () => {
                g.lineStyle(2, 0x00ffcc, 1); // Cyan highlight
                g.strokeCircle(0, 0, radius);
                label.setColor('#00ffcc');
                this.tweens.add({ targets: container, scale: 1.1, duration: 100 });
            });
            zone.on('pointerout', () => {
                g.lineStyle(2, 0x334455, 1);
                g.strokeCircle(0, 0, radius);
                label.setColor('#556677');
                this.tweens.add({ targets: container, scale: 1, duration: 100 });
            });

            this.mapContainer.add(container);
            this.territoryGraphics[td.id] = { container, g, label, radius };
        });
    }

    // ── Draw playing map ───────────────────────
    drawAllTerritories() {
        const { width, height } = this.sys.game.config;
        const data = this.gameState.config.territoriesData;

        // Cleanup
        Object.values(this.territoryGraphics).forEach(tg => tg.container.destroy());
        this.territoryGraphics = {};

        data.territories.forEach(td => {
            const state = this.gameState.getTerritory(td.id);
            if (!state) return;

            const x = td.cx * width, y = td.cy * height;
            const container = this.add.container(x, y).setDepth(10);
            
            const isPlayer = state.owner === 'player';
            const isEnemy = state.owner && state.owner !== 'player';
            const color = isPlayer ? 0x00ffcc : (isEnemy ? 0xff4444 : 0x556677);
            const radius = 20 + Math.sqrt(state.population) * 0.8;

            const g = this.add.graphics();
            
            // Base circle
            g.fillStyle(0x0f1525, 0.9);
            g.fillCircle(0, 0, radius);
            
            // Owner border (thick)
            g.lineStyle(3, color, 0.8);
            g.strokeCircle(0, 0, radius);

            // Inner fill for owned territories
            if (state.owner) {
                g.fillStyle(color, 0.15);
                g.fillCircle(0, 0, radius - 4);
            }
            container.add(g);

            // Unit Count Badge (Center)
            const armies = this.gameState.getArmiesInTerritory(td.id);
            const totalUnits = armies.reduce((sum, a) => sum + a.units.length, 0);

            if (totalUnits > 0) {
                const badge = this.add.text(0, 0, totalUnits.toString(), {
                    fontFamily: 'Orbitron', fontSize: '14px', fontStyle: 'bold', 
                    color: '#ffffff'
                }).setOrigin(0.5);
                container.add(badge);
            } else {
                // Building Icon if no units
                const buildingIcon = state.buildings.length > 0 ? '🏙️' : '';
                this.add.text(0, 0, buildingIcon, { fontSize: '12px' }).setOrigin(0.5);
            }

            // Territory Name
            const label = this.add.text(0, radius + 10, state.name.toUpperCase(), {
                fontFamily: 'Rajdhani', fontSize: '11px', fontStyle: 'bold',
                color: isPlayer ? '#00ffcc' : '#8899aa',
            }).setOrigin(0.5);
            container.add(label);

            // Interactions
            const zone = this.add.zone(x, y, radius * 2.2, radius * 2.2).setInteractive({ useHandCursor: true });
            zone.on('pointerdown', () => this.onTerritoryClick(td.id));
            zone.on('pointerover', () => {
                g.lineStyle(4, 0xffffff, 0.5);
                g.strokeCircle(0, 0, radius);
                if (!isPlayer && !isEnemy) label.setColor('#ffffff');
            });
            zone.on('pointerout', () => {
                g.lineStyle(3, color, 0.8);
                g.strokeCircle(0, 0, radius);
                if (!isPlayer && !isEnemy) label.setColor('#8899aa');
            });

            this.mapContainer.add(container);
            this.territoryGraphics[td.id] = { container, g, label, radius };
        });
    }

    // ── FrontWars HUD (Bottom Bar) ────────────
    createBottomHUD(w, h) {
        this.hud = this.add.container(0, 0).setDepth(60);

        // Bar Background (Blurry glass effect)
        const barHeight = 60;
        const bg = this.add.graphics();
        bg.fillStyle(0x0f1525, 0.95);
        bg.fillRect(0, h - barHeight, w, barHeight);
        bg.lineStyle(1, 0x1e2a44, 1);
        bg.lineBetween(0, h - barHeight, w, h - barHeight);
        this.hud.add(bg);

        // ── Left: Resources (Troops, Gold, Mats) ──
        const resStyle = { fontFamily: 'Rajdhani', fontSize: '16px', fontStyle: 'bold' };
        
        // Troops
        this.hud.add(this.add.text(30, h - 45, 'TROOPS', { ...resStyle, color: '#556677', fontSize: '12px' }));
        this.popText = this.add.text(30, h - 25, '30.5K', { ...resStyle, color: '#00ffcc' });
        
        // Gold
        this.hud.add(this.add.text(120, h - 45, 'GOLD', { ...resStyle, color: '#556677', fontSize: '12px' }));
        this.goldText = this.add.text(120, h - 25, '15.2K', { ...resStyle, color: '#ffd700' });
        
        // Materials
        this.hud.add(this.add.text(210, h - 45, 'SUPPLIES', { ...resStyle, color: '#556677', fontSize: '12px' }));
        this.matsText = this.add.text(210, h - 25, '8.4K', { ...resStyle, color: '#88aacc' });

        // Income indicators (small green text)
        this.incomeText = this.add.text(320, h - 25, '(+420)', { 
             fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#44ff44' 
        });
        this.hud.add(this.incomeText);

        // ── Center: Hotbar (Buildings) ───────────
        const createHotbarIcon = (x, key, icon, label) => {
            const btn = this.add.container(x, h - barHeight/2);
            
            const bgb = this.add.graphics();
            bgb.fillStyle(0x1a2236, 1);
            bgb.fillRoundedRect(-20, -20, 40, 40, 8);
            bgb.lineStyle(1, 0x334455, 1);
            bgb.strokeRoundedRect(-20, -20, 40, 40, 8);
            btn.add(bgb);

            const txt = this.add.text(0, -2, icon, { fontSize: '16px' }).setOrigin(0.5);
            btn.add(txt);
            
            const keyLbl = this.add.text(-18, -18, key, { 
                fontFamily: 'Share Tech Mono', fontSize: '9px', color: '#556677' 
            });
            btn.add(keyLbl);

            const typeLbl = this.add.text(0, 12, label, { 
                fontFamily: 'Twinkle Star', fontSize: '8px', color: '#8899aa' 
            }).setOrigin(0.5); // Simplified font fallback
            btn.add(typeLbl);

            this.hud.add(btn);
            return btn;
        };

        const cx = w / 2;
        createHotbarIcon(cx - 80, '1', '🏙️', 'CITY');
        createHotbarIcon(cx - 30, '2', '🏭', 'FACT');
        createHotbarIcon(cx + 30, '3', '⚔️', 'BASE');
        createHotbarIcon(cx + 80, '4', '🏰', 'FORT');

        // ── Right: End Turn & Actions ────────────
        this.createEndTurnButton(w - 120, h - 30);
    }

    createEndTurnButton(x, y) {
        const btn = this.add.container(x, y);

        const bg = this.add.graphics();
        const draw = (hover) => {
            bg.clear();
            bg.fillStyle(hover ? 0x00ffcc : 0x008866, 0.2);
            bg.fillRoundedRect(-60, -18, 120, 36, 18);
            bg.lineStyle(2, 0x00ffcc, hover ? 1 : 0.6);
            bg.strokeRoundedRect(-60, -18, 120, 36, 18);
        };
        draw(false);
        btn.add(bg);

        const lbl = this.add.text(0, 0, 'END TURN', {
            fontFamily: 'Orbitron', fontSize: '13px', fontStyle: 'bold', color: '#00ffcc'
        }).setOrigin(0.5);
        btn.add(lbl);

        const zone = this.add.zone(x, y, 120, 36).setInteractive({ useHandCursor: true });
        zone.on('pointerdown', () => this.endTurn());
        zone.on('pointerover', () => draw(true));
        zone.on('pointerout', () => draw(false));
        
        this.hud.add(btn);
    }

    // ── Territory Info Panel (Floating) ──────
    createTerritoryPanel(w, h) {
        this.panelContainer = this.add.container(0, 0).setDepth(80).setVisible(false);
        
        // Glassmorphism background
        const pw = 240, ph = 300;
        const bg = this.add.graphics();
        bg.fillStyle(0x0f1525, 0.9);
        bg.fillRoundedRect(0, 0, pw, ph, 12);
        bg.lineStyle(1, 0x00ffcc, 0.3);
        bg.strokeRoundedRect(0, 0, pw, ph, 12);
        this.panelContainer.add(bg);

        this.panelContent = [];
        this.panelBg = bg; // ref for updates
        
        // Add close button
        const close = this.add.text(pw - 20, 15, '✕', { color: '#556677', fontSize: '14px' })
            .setInteractive({ useHandCursor: true })
            .on('pointerdown', () => this.panelContainer.setVisible(false));
        this.panelContainer.add(close);
    }

    showTerritoryPanel(territoryId) {
        const { width, height } = this.sys.game.config;
        const t = this.gameState.getTerritory(territoryId);
        if (!t) return;

        // Position panel near the territory but keep on screen
        const td = this.gameState.config.territoriesData.territories.find(x => x.id === territoryId);
        let px = (td.cx * width) + 40;
        let py = (td.cy * height) - 50;

        if (px + 240 > width) px = (td.cx * width) - 280;
        if (py + 300 > height) py = height - 320;

        this.panelContainer.setPosition(px, py);
        this.panelContainer.setVisible(true);

        // Clear old content
        this.panelContent.forEach(c => c.destroy());
        this.panelContent = [];

        const pw = 240;
        let y = 20;

        const addText = (text, style) => {
            const obj = this.add.text(20, y, text, style);
            this.panelContainer.add(obj);
            this.panelContent.push(obj);
            y += obj.height + 4;
            return obj;
        };

        // Header
        addText(t.name.toUpperCase(), { 
            fontFamily: 'Orbitron', fontSize: '18px', color: '#00ffcc', fontStyle: 'bold' 
        });
        y += 5;

        // Stats
        addText(`Owner: ${t.owner || 'Neutral'}`, { 
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#8899aa' 
        });
        addText(`Pop: ${t.population} | Morale: ${t.morale}%`, { 
            fontFamily: 'Share Tech Mono', fontSize: '12px', color: '#8899aa' 
        });
        y += 10;

        // Divider
        const div = this.add.graphics();
        div.lineStyle(1, 0x334455, 0.5);
        div.lineBetween(20, y, pw - 20, y);
        this.panelContainer.add(div);
        this.panelContent.push(div);
        y += 10;

        // Buildings
        if (t.buildings.length > 0) {
            t.buildings.forEach(b => {
                const def = this.gameState.config.buildings[b.buildingId];
                addText(`▪ ${def.name} Lv.${b.level+1}`, { fontSize: '12px', color: '#ffffff' });
            });
            y += 10;
        }

        // Actions
        if (t.owner === 'player') {
            const btnY = y;
            // Build Button
            const buildBtn = this.add.text(20, btnY, '[ BUILD ]', { 
                fontFamily: 'Orbitron', color: '#00ffcc', fontSize: '12px' 
            }).setInteractive({ useHandCursor: true });
            
            buildBtn.on('pointerdown', () => this.conMgr.startBuilding('player', territoryId, 'base_factory')); // quick hack func
            this.panelContainer.add(buildBtn);
            this.panelContent.push(buildBtn);
            
            // Train Button
            const trainBtn = this.add.text(100, btnY, '[ TRAIN ]', { 
                fontFamily: 'Orbitron', color: '#00ffcc', fontSize: '12px' 
            }).setInteractive({ useHandCursor: true });
            
            trainBtn.on('pointerdown', () => {
                this.milMgr.trainUnit('player', territoryId, 'infantry');
                this.updateHUD(); // refresh resources
            });
            this.panelContainer.add(trainBtn);
            this.panelContent.push(trainBtn);
        } else if (t.owner !== 'player') {
             // Attack Button
             const atkBtn = this.add.text(20, y, '⚔ ATTACK', { 
                fontFamily: 'Orbitron', color: '#ff4444', fontSize: '14px', fontStyle: 'bold'
            }).setInteractive({ useHandCursor: true });
            
            // Find nearby army
            const playerArmies = this.gameState.getPlayerArmies('player'); // naive check
            if (playerArmies.length > 0) {
                 atkBtn.on('pointerdown', () => this.launchAttack(playerArmies[0].id, territoryId));
            }
            this.panelContainer.add(atkBtn);
            this.panelContent.push(atkBtn);
        }
    }

    // ── Interaction Logic (Same as before) ────
    onSetupTerritoryClick(td) {
        this.turnEngine.startGame(td.id, this.setupData.numAI || 2, this.setupData.difficulty);
        this.gamePhase = 'PLAYING';
        this.drawAllTerritories();
        this.updateHUD();
        this.statusText.setText('Ready for orders, Commander.');
    }

    onTerritoryClick(id) {
        this.selectedTerritory = id;
        this.showTerritoryPanel(id);
    }

    launchAttack(armyId, targetId) {
        const result = this.turnEngine.playerAttack(armyId, targetId);
        if (result.ok) {
            this.playCombatAnimation(result.result, () => {
                this.drawAllTerritories();
                this.updateHUD();
            });
        } else {
             this.statusText.setText(`⚠ ${result.reason}`);
             this.statusText.setColor('#ff4444');
             this.time.delayedCall(2000, () => {
                 this.statusText.setText('Ready for orders, Commander.');
                 this.statusText.setColor('#00ffcc');
             });
        }
    }

    endTurn() {
        if (this.gamePhase !== 'PLAYING') return;
        const report = this.turnEngine.endPlayerTurn();
        
        // Disable input during replay
        this.input.enabled = false;

        // Play all combats sequentially
        this.playTurnReplay(report, () => {
            this.input.enabled = true;
            this.gameState.turn++; // Visual turn update
            this.drawAllTerritories();
            this.updateHUD();
            
            // Show new turn notification
            const notif = this.add.text(this.sys.game.config.width/2, this.sys.game.config.height - 100, 
                `TURN ${this.gameState.turn} START`, { 
                fontFamily: 'Orbitron', fontSize: '24px', color: '#00ffcc', fontStyle: 'bold',
                stroke: '#000', strokeThickness: 4
            }).setOrigin(0.5).setAlpha(0);

            this.tweens.add({ targets: notif, alpha: 1, y: '-=20', duration: 500, yoyo: true, hold: 1000 });
        });
    }

    updateHUD() {
        const p = this.gameState.getPlayer('player');
        if (!p) return;
        this.popText.setText(this.formatNumber(p.population));
        this.goldText.setText(this.formatNumber(p.gold));
        this.matsText.setText(this.formatNumber(p.materials));
        
        const prev = this.ecoMgr.getIncomePreview('player');
        if (prev) {
            this.incomeText.setText(`(+${prev.netGold}G +${prev.netMaterials}M)`);
        }
    }

    formatNumber(num) {
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toString();
    }

    // ── Combat Animation ──────────────────────
    playCombatAnimation(combat, onComplete) {
        const t1 = this.gameState.config.territoriesData.territories.find(t => t.id === combat.attackerSurvivors[0]?.territoryId || combat.territory); // Source is hard to find if attacker moves, assuming adjacent
        // Actually, we need 'from' and 'to'. Combat result doesn't store 'from'. 
        // We can infer 'from' if we know the attacker's previous location, but simpler is to use the 'territory' (defender) and a random adjacent point or just center-screen if unknown.
        // Wait, 'playerAttack' knows the army. 'turnReport' allows us to find it.
        // Let's rely on finding coordinates.
        
        // For now, simpler visual: Flash the defended territory.
        const targetId = combat.territory;
        const targetData = this.gameState.config.territoriesData.territories.find(t => t.id === targetId);
        if (!targetData) { if(onComplete) onComplete(); return; }

        const { width, height } = this.sys.game.config;
        const tx = targetData.cx * width;
        const ty = targetData.cy * height;

        // 1. Camera pan (if far)
        this.cameras.main.pan(tx, ty, 300, 'Power2');

        // 2. Explosion Particles
        const emitter = this.add.particles(tx, ty, 'flare', {
            speed: { min: 50, max: 150 },
            scale: { start: 0.6, end: 0 },
            blendMode: 'ADD',
            lifespan: 600,
            quantity: 20
        });
        emitter.explode();

        // 3. Floating Text
        const dmg = combat.defenderLosses + combat.attackerLosses;
        const text = this.add.text(tx, ty - 20, `-${dmg} UNITS`, {
            fontFamily: 'Orbitron', fontSize: '20px', color: '#ff4444', fontStyle: 'bold',
            stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5);

        this.tweens.add({
            targets: text,
            y: ty - 60,
            alpha: 0,
            duration: 1500,
            onComplete: () => {
                text.destroy();
                emitter.destroy();
                if (onComplete) onComplete();
            }
        });

        // 4. Update territory visual immediately to reflect ownership change if any
        if (combat.attackerWins) {
            this.time.delayedCall(500, () => this.drawAllTerritories());
        }
    }

    playTurnReplay(report, onComplete) {
        if (!report.combatResults || report.combatResults.length === 0) {
            if (onComplete) onComplete();
            return;
        }

        let i = 0;
        const next = () => {
            if (i >= report.combatResults.length) {
                if (onComplete) onComplete();
                return;
            }
            const combat = report.combatResults[i++];
            this.playCombatAnimation(combat, () => {
                this.time.delayedCall(300, next); // Small pause between battles
            });
        };
        next();
    }

    showVictory() { this.scene.start('MenuScene'); }
    showDefeat() { this.scene.start('MenuScene'); }
}
