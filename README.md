# 🏁 MAD EARTH GRAND PRIX

> **"It's only humans, after all."**  
> *Gerencie uma equipe de corrida no reality show mais brutal da galáxia.*

---

## 🎮 Sobre o Jogo

A humanidade criou a inteligência artificial, declarou guerra às próprias máquinas e perdeu 80% da população ao recorrer ao arsenal nuclear. Os sintéticos partiram para as estrelas e encontraram outras civilizações. Juntos, criaram reality shows de mortalidade controlada para preservar o que restava da espécie. Bilhões de espectadores fizeram de negociar humanos um grande negócio. No **Mad Earth Grand Prix**, esse negócio é feito de corridas armadas transmitidas ao vivo.

Em **MAD EARTH**, você não pilota o carro. Você é o **empresário alienígena** dono da equipe: acompanha as corridas do camarote, decide quando disparar as armas remotamente, vê seus humanos evoluírem (ou explodirem) ao longo de uma temporada inteira e tenta construir lendas memoráveis antes que a pista acabe com elas.

O Mad Earth Grand Prix segue três máximas.
- **Fama** vale mais que talento.
- **Audiência** vale mais que vitórias.
- **Lucro** vale mais que vidas.

---

## ⚡ Principais Diferenciais

- **Pilotagem 100% Humana (Regra da Comissão Galáctica):** você nunca controla volante nem acelerador. Cada piloto dirige de acordo com seus atributos (`Velocidade`, `Curvas`, `Precisão`, `Estamina`, `Ataque`, `Sobrevivência`, `Carisma`, `Sorte` fixa e `Fama` orgânica) e sua personalidade (*Psicopata*, *Showman*, *Calculista*, *Medroso*, *Vingativo*, *Destemido*, etc.).
- **Modo Camarote (Link Remoto de Armas):** alterne a qualquer momento entre assistir como espectador ou assumir o gatilho remoto das armas do seu carro (**Metralhadora**, **Míssil Teleguiado** e **Minas com dano em área**), liberadas a partir da 2ª volta.
- **Sem Pit Stop e com Mercado na Pós-Temporada** — carcaças ficam no asfalto até o fim da prova. Entre etapas da carreira, a equipe pode preencher uma vaga com um reserva ou mecânico do próprio elenco. O mercado de humanos reabre na pós-temporada.
- **Sponsor Drops (Estilo Jogos Vorazes):** raríssimos (no máximo 1 por corrida, só armamento, sem cura), enviados pelos fãs galácticos aos humanos mais famosos e sortudos.
- **Títulos Únicos & Memorial:** todo humano nasce apenas com nome e sobrenome. Ao sobreviver a muitas corridas, acumular eliminações ou conquistar títulos, você escolhe um **epíteto único** que o acompanha na história (e no Memorial, quando inevitavelmente morrer).

---

## 🗺️ Circuitos 3D Isométricos

Quatro circuitos gerados por spline 3D, cada um com identidade visual e perfil de combate próprios:

1. **Paris 2077** — *Misto Clássico* (noite neon, asfalto molhado e equilíbrio entre curvas e retas).
2. **Atacama Refinery** — *Velocidade Extrema* (deserto industrial alaranjado, retões propícios a mísseis).
3. **Neo-Tokyo Floodway** — *Estreito & Mortal* (canal urbano técnico onde destroços tornam cada volta letal).
4. **SP Scrap Ring** — *Anel de Sucata* (ferro-velho rápido de combates curtos com metralhadora e minas).

---

## 🧭 Status do Projeto

| Fase | Escopo | Status |
|---|---|---|
| **Fase 1** | Engine Web 3D isométrica (Three.js), física 2D com contra-esterço, IA de 7 raias, combate espacial, destroços, Sponsor Drops e Modo Camarote | ✅ Concluída |
| **Fase 2** | 4 circuitos 3D temáticos, simulação de temporada com 8 etapas e grid decrescente, evolução de XP/perks, Títulos Únicos, Memorial e Laboratório de simulação em lote | ✅ Concluída |
| **Fase 3** | Camada completa de Manager: economia, mercado de compra/venda de humanos na pós-temporada, garagem/upgrades, engenheiros, instalações (Conforto vs. Exploração) e patrocinadores | 🚧 Planejada |

---

## 🛠️ Tecnologias

- **TypeScript + React + Tailwind CSS** (interface de transmissão galáctica e Hub da Temporada)
- **Three.js** (renderização 3D isométrica em WebGL)
- **Motor determinístico próprio** (`src/sim/`, desacoplado da renderização, com suporte a `seed` e simulação *headless* em lote)
- **Web Audio API** (efeitos sonoros sintetizados no navegador, sem assets externos pesados)

---

## 🚀 Como Rodar Localmente

Pré-requisito: **Node.js 20+**.

```bash
cd game
npm install
npm run dev
```

Para gerar o build de produção:

```bash
cd game
npm run build
```

> **Deploy automático:** o repositório já conta com [deploy-pages.yml](.github/workflows/deploy-pages.yml) configurado para publicar automaticamente no **GitHub Pages** a cada `push` em `main`/`master` (basta ativar *Settings → Pages → Source: GitHub Actions*).

---

## 📂 Documentação de Design (`docs/`)

- [Lore e Introdução narrativa do jogo](docs/Lore%20e%20Introdu%C3%A7%C3%A3o%20narrativa%20do%20jogo.md) — Origem do universo e roteiro da abertura.
- [Mad Earth.md](docs/Mad%20Earth.md) — Universo, regras oficiais e roadmap.
- [Jornada do jogador.md](docs/Jornada%20do%20jogador.md) — Fluxo completo da experiência do jogador (Fase 3).
- [FASE_3_ESPECIFICACAO.md](docs/FASE_3_ESPECIFICACAO.md) — Arquitetura técnica, contratos de dados e mapa do `balanceConfig.ts`.
- [Patrocinadores.md](docs/Patrocinadores.md) — As 11 marcas satíricas e seus decks de cláusulas Roguelike.
- [Equipes e Aliens.md](docs/Equipes%20e%20Aliens.md) — As 10 equipes alienígenas fixas (10 níveis de dificuldade).
- [Os humanos.md](docs/Os%20humanos.md) — Atributos, traços de personalidade, perks e Títulos Únicos.
- [Skills do mundo.md](docs/Skills%20do%20mundo.md) — Piloto vs. Carro (4 arquétipos) e sistemas de gestão.
- [MOTOR_DE_CORRIDA.md](docs/MOTOR_DE_CORRIDA.md) — Especificação técnica da engine 3D e checklist das fases.
