# Conflict of Nations — Juego de estrategia con Química

Juego de **estrategia por turnos** tipo "Conflict of Nations" construido con **JavaScript** y arquitectura modular (escenas, entidades y motores). Añade un toque original: mecánicas de **química** (reacciones) integradas en el juego.

---

## Qué incluye

- Mapa del mundo con territorios y turnos.
- Gestión de economía, construcción y ejército.
- Combate y resolución de conflictos.
- IA para oponentes.
- Motor de química (`chemistry_engine.js` y `reactions.js`) con reacciones que influyen en el juego.

## Cómo usarlo

Abre `index.html` en tu navegador. No requiere dependencias externas ni servidor.

```
index.html
css/style.css          # Estilos
js/
├── game.js            # Entrada del juego
├── chemistry_engine.js# Motor de química
├── reactions.js       # Reacciones químicas
├── core/              # Turnos, economía, combate, territorios, construcción, estado, IA
├── entities/          # Unidades, soldados, bases, cuarteles, IA
└── scenes/            # Menú, batalla, mapa del mundo, UI, boot
```

## Mecánicas

- Estrategia por turnos clásica (recursos, construcción, unidades, conquista).
- Oponentes controlados por IA.
- Capa de química: las reacciones afectan el desarrollo del juego.

---

Hecho por Aissa Dev
