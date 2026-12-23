# Guia de Criação de Assets SVG 2.5D — Mad Earth

Para gerar uma peça a partir de uma referência, siga o [agente de produção P6](../../../docs/mad_earth_face_asset_agent.md). A entrega termina nos SVGs, na prévia e no manifesto para revisão manual.

### Editar no Affinity

Em **Gerenciar → Baixar SVG**, o Lab gera uma cópia com cores chapadas, sem mesclagem nem transparência. Mantenha os nomes dos grupos. O pescoço tem um grupo por camada, com as curvas dentro dele. Não é preciso renomear cada curva. Para novas camadas use nomes como `torso_base`, `torso_shade`, `torso_shine`, `torso_ink` e `torso_rim`. Nos olhos e sobrancelhas, preserve também `left` e `right`. Nas bocas, separe `lip`, `teeth`, `tongue` e `cavity`.

Exporte os caminhos vetoriais na prancha original, sem rasterizar. Ao importar ou substituir, o Lab atribui classes e descarta a pintura do editor. As regras em `engine/art-css.js` controlam a aparência da peça importada. Preserve o arquivo de trabalho se quiser manter as cores de edição.

### Cabelos e materiais

No cabelo, use `front_base`, `front_secondary` e `front_tertiary` para cor principal, mechas e terceira cor. A parte traseira usa o prefixo `back_` e compartilha as três cores. Só a base e a tinta são obrigatórias. É possível publicar só a frente ou só a parte traseira.

Para acessórios incorporados a qualquer peça, use os sufixos `_material1`, `_material2` e `_material3`. Cada canal compartilha o mesmo acabamento entre as poses de um modelo. Em **Gerenciar**, marque os acabamentos permitidos e salve o modelo. A paleta do piloto mostra os canais usados na combinação atual. O DNA guarda a escolha de cada peça separadamente.

### Revisar no Laboratório de Pilotos

1. Monte o piloto de referência e abra **Biblioteca → Importar**. Confira a validação do SVG ou ZIP e salve o rascunho.
2. Em **Rascunhos**, clique na miniatura. Selecione o arquivo e arraste a peça ou ajuste X e Y em unidades da prancha 1080 × 1440. A escala usa a âncora do manifesto. Para SVGs avulsos, a bancada usa a referência da categoria.
3. Alterne entre **Mover peça**, **Girar rosto** e **Ver original**. Confira o giro automático e as seis expressões. Se faltar uma pose, a bancada mantém a peça selecionada. Para avaliar o olho fechado, escolha **Piscada** na lista.
4. Clique em **Salvar ajustes**. Cada arquivo tem seu próprio encaixe. O rascunho e os ajustes ficam no navegador e endereço usados para abrir o Lab. O SVG de origem, o piloto ativo e o catálogo permanecem intactos.

Na vista frontal, com movimento e respiração desligados e encaixe zerado, a posição da peça é a da prancha. Para inspecionar o arquivo bruto, use **Baixar SVG**. Ajustes salvos na bancada pertencem ao rascunho ou ao catálogo local e não são gravados nas curvas baixadas.

### Fontes de fábrica

As curvas da cabeça, das orelhas, do pescoço e do tronco ficam em `assets/brawler_hq` e `assets/valkyrie_hq`. A tinta sob o queixo do Brawler faz parte de `neck_ink`. A forma da pele e o contorno juntos delimitam a máscara para o movimento facial. As orelhas já têm as bordas aparadas. Nos dois diretórios de `assets/mouths_sheet`, cada `poses.json` lista as seis bocas ativas com suas âncoras. Arquivos de estudos que ficaram fora da lista não entram no catálogo.

Para reconstruir os módulos estáticos e o pacote de exemplo, execute `node scripts/build-pilot-zip.mjs` na pasta `game`. O gerador lê apenas o formato interno de grupos e caminhos em coordenadas finais. Para arquivos livres do Affinity, use o importador do Lab. O comando `node scripts/build-pilot-art.mjs --check` verifica se os dados correspondem aos SVGs sem gravar alterações.

### Administrar o catálogo local

Use **Gerenciar** no cartão. Selecione uma expressão antes de baixar, substituir ou excluir. A substituição mantém o ID e os ajustes. Para experimentar em separado, duplique o modelo e trabalhe na cópia em Rascunhos. Para publicar, escolha o gênero e complete as poses do estilo.

O catálogo preserva ao menos um modelo completo M e um F em cada categoria obrigatória. Unissex não substitui esse mínimo. Excluir uma pose retira o modelo inteiro da geração e guarda as restantes em Rascunhos. O DNA que aponta para um modelo removido usa uma alternativa disponível do mesmo gênero. Não há lixeira. O catálogo local fica no IndexedDB da origem do Lab e não altera os arquivos do repositório.

Para criar novas peças (rostos, cabelos, pescoços, uniformes, olhos, sobrancelhas, narizes, bocas, acessórios) com **encaixe 1:1** no Laboratório e no jogo, use o arquivo guia editável:

👉 **[templates/TEMPLATE_PILOTO_24D.svg](./templates/TEMPLATE_PILOTO_24D.svg)** (`1080 × 1440 px` · proporção `3:4`)

Abra esse `.svg` direto no **Illustrator, Inkscape, Figma ou Affinity Designer**, trave a camada `99_GUIAS_NAO_EXPORTAR` e desenhe dentro das camadas `01` a `16` (escondendo a camada `99` ao exportar).

---

## 1. Ordem Z Real das Camadas (Fundo → Frente)

O motor 2.5D ([engine/rig.js](./engine/rig.js)) empilha e movimenta cada camada com profundidades de parallax independentes:

| Ordem Z | Camada no Template SVG | Grupo no Motor 2.5D | O que vai aqui | Parallax |
|---:|---|---|---|---|
| **01** | `01_back` | `.back` | Fundo opcional | Estático |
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
| **12** | `12_mouth` | `lips` | Boca com máscara labial por pose (6 expressões) | `snout` |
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
| **Linha do cabelo / testa livre** | `y: 340 .. 515` | Evite franja cobrindo abaixo de `y = 515` para as sobrancelhas subirem em *Surpreso* / *Insano* |
| **Sobrancelhas** | `y: 528 .. 604` (pivôs `(395, 565)` e `(685, 565)`) | Desenhe só a esquerda no catálogo se for simétrica |
| **Linha dos olhos** | **`y = 626`** (pivôs `(405, 626)` e `(675, 626)`) | Mantenha o centro da pupila em `(405, 626)` para o piscar e o olhar funcionarem sem deslocamento |
| **Orelhas / Headset** | `x: 135..250` e `830..945`, `y: 540..850` | Alinhadas entre a sobrancelha e a ponta do nariz |
| **Nariz** | `x: 454..626`, `y: 600..836` | Ponte centrada em `x = 540` |
| **Boca** | Fechada: `y = 876` · Zona aberta: `x: 348..732`, `y: 836..1030` | Deixe espaço limpo até `y = 1030` acima do queixo para bocas de *Insanidade* / *Sorriso aberto* |
| **Ângulo da mandíbula** | `y ≈ 862` | Mais baixo/largo em rostos quadrados (`M`); mais alto/suave em rostos ovais/arredondados (`F`) |
| **Base do queixo** | `y ≈ 1110` (M) / `1045..1090` (F) | Preserve o contorno neutro e a sobreposição com o pescoço |

---

## 3. Regras de Sangria (*Bleed*) e Separação de Hachuras — Para o 2.5D Nunca Abrir Buraco nem Duplicar Traço

Como `#skull`, `#neck` e `#torso` se mexem em velocidades diferentes no parallax e na respiração:
1. **Pescoço ↔ Queixo (`04_neck`):** estique o topo do pescoço **continuamente até `y ≈ 800..820`** por trás da mandíbula (sem degraus retos), respeitando a largura anatômica natural da referência (sem afinar demais em rostos femininos).
2. **Pescoço ↔ Ombros e Clavículas (`04_neck` vs `03_torso_back`):** o **pescoço carrega apenas o cilindro vertical + tendões** (fechando em U suave na fúrcula esternal, **sem pegar os ombros nem os ossinhos da clavícula**). Já o **torso é o dono exclusivo dos ombros, trapézios e clavículas**, mantendo a **continuidade fluida dos ombros/trapézios por trás do pescoço sem corte plano horizontal** — assim o pescoço desliza no parallax 2.5D sem nunca revelar degrau ou duplicar a clavícula.
3. **Proibição de Hachura Duplicada (*Single-Owner Hatching*):** em toda zona de sobreposição entre duas layers móveis (principalmente *pescoço ↔ ombros*), **apenas 1 layer carrega as hachuras**. Na layer de trás (`torso`), mantenha a região central atrás do pescoço limpa (só pele base/sombra suave), deixando **todas as hachuras dos tendões exclusivamente no `neck`** e no `torso` os ombros contínuos, as clavículas e as hachuras externas.
4. **Cabelo Traseiro ↔ Cabeça (`02_hair_back`):** faça a massa do cabelo de trás passar por trás de todo o crânio (não só nas pontas soltas), para não abrir fenda entre o crânio e o cabelo quando a cabeça inclina.
5. **Traços com espessura variável:** no editor vetorial, converta traços caligráficos em contorno (*Expand / Outline Stroke*) para preservar o peso orgânico exato de HQ no navegador.

---

## 4. Boca e batom

Exporte uma máscara vetorial `lip` por pose, com os lábios separados de dentes, língua e interior da boca. A máscara usa o mesmo espaço e a mesma transformação da boca. O estilo define a anatomia e a cor natural opcional. O DNA guarda só a cor do batom em `colors.lip` (vazio quando desligado). Trocar de rosto ou gênero não muda a máscara da boca escolhida.

Pranchas novas usam a ordem **Padrão, Surpreso, Triste, Furioso, Feliz, Insano**. O adaptador em [parts/mouths.js](./parts/mouths.js) mantém os índices de expressão do jogo. Para testar, alterne as seis expressões com e sem batom em ambos os rostos. Se faltar uma máscara, corrija o SVG da pose antes de aprová-lo.

## 5. Variáveis de Cor e Camadas CSS

Ao integrar seus SVGs no catálogo (`parts/*.js`), trocamos as cores fixas pelas variáveis do motor:
- `var(--skin)` (pele — usada em `07_face_outline`, `04_neck`, orelhas)
- `var(--hair)` (cabelo — `02_hair_back` e `15_hair_front`)
- `var(--iris)` (íris), `var(--suit)` (uniforme da equipe), `var(--gear)` (headset/destaque da equipe), `var(--rim)` (luz lateral da pista), `var(--bg)` (fundo).

E classificamos cada shape em `.base`, `.shade`, `.black`, `.hatch`, `.shine`, `.edge` ou `.line` para os sliders de **Luz e tinta** e **Camadas** do Laboratório funcionarem automaticamente em todas as peças!
