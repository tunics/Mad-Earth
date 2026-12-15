# MAD EARTH — Guia de Produção 3D: Pista de Paris (v2.0)

> **Fonte única de verdade** para criação dos assets 3D da pista **Paris (Circuito Neon nas Ruínas)**.
> Se alguma imagem de referência divergir nos textos/números internos, **vale sempre este guia + `palette.json` + `assets.csv`**.

---

## 1. Estrutura de Pastas do Projeto

### Fora do build do jogo (`docs/art-paris/`)
- `GUIA_PARIS.md` — Este guia de produção e regras técnicas.
- `assets.csv` — Inventário oficial de peças, metas de triângulos por LOD e status.
- `palette.json` / `palette.png` — Paleta oficial (24 funções de cor sRGB).
- `references/` — Apenas as 7 imagens oficiais curadas:
  1. `01_circuito_mapa_mestre.png` — Mapa visual oficial da pista, zonas, arquibancadas amarelas, jardins e monumentos.
  2. `02_circuito_zonas.png` — Mapa limpo de zonas para geração procedural.
  3. `03_building_modules.png` — 6 formatos de prédios, breakdown modular e props urbanos.
  4. `04_landmarks_and_props.png` — Monumentos (Torre Eiffel + Arco do Triunfo 3 vistas), elementos de pista e vegetação.
  5. `05_building_cafe_4views.png` — Turnaround 4 vistas (Esquina Café).
  6. `06_building_ruined_4views.png` — Turnaround 4 vistas (Bloco Arruinado).
  7. `07_building_racing_4views.png` — Turnaround 4 vistas (Bloco Racing).
- `decals-src/` — PNGs 512×512 individuais + `preview.png` para editar e gerar o atlas.
- `blender-src/` — Arquivos `.blend` editáveis de autoria (`ME_BLD_Paris.blend`, `ME_BLD_Kit.blend`).

### Dentro do jogo (`game/public/` — apenas runtime leve!)
- `game/public/models/paris/` — Apenas os `.glb` finais otimizados (`L0/L1/L2/L3` + kits) e `layout.json`.
- `game/public/decals/` — Apenas `atlas.png` (ou `.webp`) + `manifest.json`.

---

## 2. Direção Artística & Padrão Técnico (Three.js — 60 FPS)

- **Estilo:** Low-poly robusto com **flat shading**, formas grandes e silhueta forte lida de câmera isométrica a 50°.
- **Escala e Orientação:** `1 m = 1 unidade` | Blender Z-up → exportação glTF/GLB **Y-up** padrão | Origem na base (`y = 0`) e pivô estável.
- **Materiais (máx. 4 por bloco/kit):**
  - `ME_Opaque`: geometria opaca consolidada usando **vertex colors (`COLOR_0`)** com `baseColorFactor` branco (cores conforme `palette.json`). Nenhuma textura obrigatória para pedra/metal/telhado.
  - `ME_NeonPink`, `ME_NeonCyan`, `ME_NeonAmber`: materiais emissivos separados para letreiros/faixas LED (não criar `PointLight` por letreiro!).
  - `ME_Decals`: usa o **único atlas compartilhado** (`decals/atlas.png` ou `.webp`) com `alphaTest ~0.42–0.5` e UVs do `manifest.json`.
- **Nomenclatura obrigatória:** `ME_BLD_*` (prédios), `ME_TRK_*` (pista/arquibancadas), `ME_LMK_*` (monumentos), `ME_VEG_*` (vegetação/jardins), `ME_PRP_*` (props urbanos).
- **LODs estruturais (sem decimação cega):** `L0` (close-up/camarote), `L1` (câmera de corrida padrão), `L2` (média distância), `L3` (horizonte).
- **Regra crítica para procedural (empenas):** todo prédio ou bloco reutilizável exportado para o jogo deve ter **empenas laterais fechadas** (sem buracos abertos nas laterais) para poder ser girado e combinado livremente pelo gerador de quarteirões.
- **Marcas do universo Mad Earth:** substituir a marca provisória `LES` no atlas de decals e telões pelas marcas oficiais do jogo (**Molly**, **McDrogas**, **Little Tiger**, **IFode**, **Opaque AI**, **SmolksGarden**, **FaceStonks**).

---

## 3. Divisão de Responsabilidade (Blender vs Engine Three.js)

### O que produzir no Blender (`.glb`)
1. **Prédios fechados (`ME_BLD_*`):** 4–5 blocos/quarteirões fechados com empenas (reto, esquina 90°/L, esquina chanfrada/curva, bloco bem destruído com canto colapsado e entulho).
2. **Arquibancadas (`ME_TRK_Grandstand_*`):** módulo reto (`~15m`, cobertura amarela + torcida em `COLOR_0` + totens LED nas pontas) e módulo curto/curvo (`~9m` para rotatória do Arco e hairpin sul).
3. **Monumentos (`ME_LMK_*`):**
   - `ME_LMK_Eiffel_LED` (55–75 m de altura de jogo, 4 pernas + treliça limpa + anel de 3–4 telões LED no 1º andar + topo quebrado).
   - `ME_LMK_Arc_Triomphe` (26–34 m largura, 24–32 m altura, arco central aberto + danos + banners; pista contorna em 270° na rotatória).
4. **Kit Vegetação & Jardins (`ME_VEG_Paris.glb`):** 2 árvores verde-oliva/amarelada (copa poliedro), 1–2 árvores secas, 1–2 arbustos/cercas vivas e **1 fonte circular de praça**.
5. **Kit Pista & Props Urbanos (`ME_PRP_Paris.glb`):** pórtico de largada, torre de holofote, poste com banner neon vertical, barreira LED/chevron `>>>`, barreira Jersey, tenda/container de paddock, poste parisiense, banco, lixeira/caçamba, bollards e monte de entulho.

### O que NÃO precisa modelar no Blender (gerado proceduralmente no Three.js)
- Asfalto urbano da pista, faixas brancas, zebras vermelho/branco, linha quadriculada e setas amarelas `>>>` no chão;
- Muretas contínuas da pista acompanhando a spline;
- Malha de ruas secundárias cinzas com faixas de pedestre, calçadas elevadas dos quarteirões e gramado/caminhos claros dos Jardins;
- Troca automática de LOD (`L0/L1/L2/L3`) e `InstancedMesh` para manter 60 FPS.
