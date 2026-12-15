# MAD EARTH GRAND PRIX (Engine Web 3D Isométrica)

Engine do jogo em **TypeScript + React + Three.js + Tailwind CSS** (Fases 1 e 2 concluídas: 4 circuitos 3D, simulação de temporada com 8 etapas e grid decrescente, Títulos Únicos, Memorial, Modo Camarote e Laboratório de Lote).

## Desenvolvimento local

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
```

> **Jogar a partir do build local (`dist/`):** se você já tiver a pasta `dist/` compilada, pode rodar `node serve.mjs` (ou duplo clique em `jogar.bat`) e abrir `http://127.0.0.1:5178`.

## Atalhos durante a corrida 3D

- **Arrastar com o mouse:** mover câmera isométrica
- **Scroll do mouse:** zoom
- **Clique em um carro 3D ou piloto no placar:** seguir piloto e ver telemetria
- **`C`:** alternar entre Câmera Geral e Seguir Piloto
- **`Espaço`:** pausar / retomar
- **`1` / `2` / `3`:** disparar Metralhadora / Míssil / soltar Mina (quando estiver no **Modo Camarote**)
