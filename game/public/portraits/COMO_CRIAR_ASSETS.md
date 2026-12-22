# Guia de Criação de Assets SVG 2.4D — Mad Earth

Para criar novas peças (rostos, cabelos, pescoços, uniformes, olhos, sobrancelhas, narizes, bocas, acessórios) com **encaixe 1:1** no Laboratório e no jogo, use o arquivo guia editável:

👉 **[templates/TEMPLATE_PILOTO_24D.svg](./templates/TEMPLATE_PILOTO_24D.svg)** (`1080 × 1440 px` · proporção `3:4`)

Abra esse `.svg` direto no **Illustrator, Inkscape, Figma ou Affinity Designer**, trave a camada `99_GUIAS_NAO_EXPORTAR` e desenhe dentro das camadas `01` a `16` (escondendo a camada `99` ao exportar).

---

## 1. Ordem Z Real das Camadas (Fundo → Frente)

O motor 2.4D ([engine/rig.js](./engine/rig.js)) empilha e movimenta cada camada com profundidades de parallax independentes:

| Ordem Z | Camada no Template SVG | Grupo no Motor 2.4D | O que vai aqui | Parallax |
|---:|---|---|---|---|
| **01** | `01_back` | `.back` | Fundo + disco solar | Estático |
| **02** | `02_hair_back` | `backHair` | **Cabelo de trás — atrás de TUDO** (atrás do tronco, ombros e pescoço: cabelo longo, afro, rabo, chanel) | Contrabalanceia (`-14x`) + leve rotação |
| **03** | `03_torso_back` | `torsoBack` | Parte traseira da gola e ombros (fica **atrás do pescoço**) | Leve (`+3x`) + respiração |
| **04** | `04_neck` | `neck` | **Pescoço separado** (cor `--skin`, livre para combinar qualquer pescoço com qualquer macacão) | Intermediário (`+5.5x`) + respiração |
| **05** | `05_torso_front` | `torsoFront` | Lapela, zíper e frente da gola (passa **na frente da base do pescoço**) | Leve (`+3x`) + respiração |
| **06** | `06_headgear_back` | `headset` (trás) | Orelhas livres (`behindFace: true`) ou arco traseiro do headset | Acompanha `skull` |
| **07** | `07_face_outline` | `faceOutline` + `#mask` | Silhueta fechada do rosto (define também o recorte interno de sombras/barba) | `skull` (`+10x`) + rotação |
| **08** | `08_face_shading` | `sideFace` + `stubble` | Planos de sombra, hachuras e barba por fazer (recortados por `#mask`) | `skull` |
| **09** | `09_eyes` | `socket` / `orb` / `pupil` | Olhos e órbitas | `facial` (`+36x`) + olhar independente |
| **10** | `10_brows` | `brow0` / `brow1` | Sobrancelhas | `facial` + ângulo/altura por expressão |
| **11** | `11_nose` | `nose` | Nariz (mais projetado para frente) | `facial` + extra (`+14x`) |
| **12** | `12_mouth` | `lips` | Boca (9 expressões) | `snout` |
| **13** | `13_mustache` | `whiskers0` / `whiskers1` | Bigode articulado pelo ângulo dos cantos da boca | `snout` + rotação no pivô `(540, 838)` |
| **14** | `14_marks` | `cut` / `.scar` | Cicatrizes, esparadrapo, brincos, pintura de guerra | Acompanha região |
| **15** | `15_hair_front` | `crown` | **Cabelo da frente** (franja, topete, moicano, laterais sobre a testa) | Topo projetado (`+22x`) + `skewX` |
| **16** | `16_headgear_front` | `cup` / `mike` | Copos do headset, microfone, óculos/visor na frente de tudo | Projetado nas laterais |

---

## 2. Marcos Anatômicos & Zonas Seguras (`1080 × 1440`)

| Marco | Coordenadas exatas | Regra para encaixar em todos os pilotos |
|---|---|---|
| **Eixo de simetria** | `x = 540` | Peças simétricas podem ser desenhadas só na metade esquerda (`x ≤ 540`) e espelhadas com `h.both(...)` |
| **Zona segura do quadro** | `x: 60..1020`, `y: 40..1420` | Mantenha pontas de cabelo/headset dentro dessa margem para não cortar no parallax |
| **Topo do crânio** | `y = 180` | Base do crânio careca |
| **Linha do cabelo / testa livre** | `y: 340 .. 515` | Evite franja cobrindo abaixo de `y = 515` para as sobrancelhas subirem em *Surpreso* / *Medo* |
| **Sobrancelhas** | `y: 528 .. 604` (pivôs `(395, 565)` e `(685, 565)`) | Desenhe só a esquerda no catálogo se for simétrica |
| **Linha dos olhos** | **`y = 626`** (pivôs `(405, 626)` e `(675, 626)`) | Mantenha o centro da pupila em `(405, 626)` para o piscar e o olhar funcionarem sem deslocamento |
| **Orelhas / Headset** | `x: 135..250` e `830..945`, `y: 540..850` | Alinhadas entre a sobrancelha e a ponta do nariz |
| **Nariz** | `x: 454..626`, `y: 600..836` | Ponte centrada em `x = 540` |
| **Boca** | Fechada: `y = 876` · Zona aberta: `x: 348..732`, `y: 836..1030` | Deixe espaço limpo até `y = 1030` acima do queixo para bocas de *Insanidade* / *Sorriso aberto* |
| **Ângulo da mandíbula** | `y ≈ 862` | Mais baixo/largo em rostos quadrados (`M`); mais alto/suave em rostos ovais/arredondados (`F`) |
| **Base do queixo** | `y ≈ 1110` (M) / `1045..1090` (F) | Deformação de nutrição (*Chassi de grilo*) puxa as bochechas para dentro entre `y = 700..960` |

---

## 3. Regras de Sangria (*Bleed*) e Separação de Hachuras — Para o 2.4D Nunca Abrir Buraco nem Duplicar Traço

Como `#skull`, `#neck` e `#torso` se mexem em velocidades diferentes no parallax e na respiração:
1. **Pescoço ↔ Queixo (`04_neck`):** estique o topo do pescoço **continuamente até `y = 820`** por trás da mandíbula (com leve afunilamento lateral, **sem degraus retos** e com largura encaixada para dentro dos cantos do maxilar), senão aparece quebra/fresta quando o piloto olha para cima.
2. **Pescoço ↔ Tronco/Gola (`04_neck`):** desça a base do pescoço até **`y = 1310`** por trás de `05_torso_front` (ou conecte suavemente sobre o peito/clavícula), senão aparece espaço vazio na respiração.
3. **Proibição de Hachura Duplicada (*Single-Owner Hatching*):** em toda zona de sobreposição entre duas layers móveis (principalmente *pescoço ↔ ombros*), **apenas 1 layer carrega as hachuras**. Na layer de trás (`torso`), mantenha a região central atrás do pescoço limpa (só pele base/sombra suave), deixando **todas as hachuras dos tendões exclusivamente no `neck`** e no `torso` apenas contorno dos ombros, clavículas e hachuras externas.
4. **Cabelo Traseiro ↔ Cabeça (`02_hair_back`):** faça a massa do cabelo de trás passar por trás de todo o crânio (não só nas pontas soltas), para não abrir fenda entre o crânio e o cabelo quando a cabeça inclina.
5. **Traços com espessura variável:** no editor vetorial, converta traços caligráficos em contorno (*Expand / Outline Stroke*) para preservar o peso orgânico exato de HQ no navegador.

---

## 4. Variáveis de Cor e Camadas CSS

Ao integrar seus SVGs no catálogo (`parts/*.js`), trocamos as cores fixas pelas variáveis do motor:
- `var(--skin)` (pele — usada em `07_face_outline`, `04_neck`, orelhas)
- `var(--hair)` (cabelo — `02_hair_back` e `15_hair_front`)
- `var(--iris)` (íris), `var(--suit)` (uniforme da equipe), `var(--gear)` (headset/destaque da equipe), `var(--rim)` (luz lateral da pista), `var(--bg)` e `var(--sun)` (fundo/disco).

E classificamos cada shape em `.base`, `.shade`, `.black`, `.hatch`, `.shine`, `.edge` ou `.line` para os sliders de **Luz e tinta** e **Camadas** do Laboratório funcionarem automaticamente em todas as peças!
