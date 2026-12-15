# Patrocinadores Alienígenas & Terrestres — Sistema Roguelike

No **Mad Earth Grand Prix**, os patrocinadores funcionam como **decks Roguelike de contratos**: cada marca possui identidade própria, **Fama mínima** para desbloquear, **Luvas iniciais** (pagamento imediato na assinatura), **Duração em corridas** (`3`, `4` ou `8`) e **Multa de rescisão** caso o jogador queira quebrar o contrato antes do fim.

> **Mecânica Roguelike por Corrida:** enquanto o contrato está ativo, antes de **cada etapa** a marca sorteia **3 cláusulas** do seu pool temático e o jogador escolhe **1** para valer naquela corrida (adaptando a aposta ao circuito e ao estado do seu carro!). Quando acabam as corridas do contrato, novas marcas são oferecidas conforme sua **Fama da Equipe atual**.
>
> *(Todos os valores em Créditos Galácticos `₵` abaixo são a referência base e ficam centralizados em `src/sim/balanceConfig.ts` para calibração no Laboratório.)*

---

## 🥉 Tier 1 — Início & Sobrevivência (Fama `0+`)

### 1. Molly
- **Segmento:** Empresa de Maria Mole
- **Slogan:** *"Porque o que vc quer tá mole"*
- **Fama mínima:** `0` | **Duração:** `3 corridas` | **Luvas:** `₵400` | **Multa:** `₵250 / corrida restante`
- **Identidade:** **Sobrevivência & Chegar Vivo** *(porto seguro para equipes iniciantes)*
- **Pool de Cláusulas Roguelike (sorteia 3 por etapa):**
  1. **Chegar Inteiro:** terminar a corrida vivo → `+₵900` *(+`₵250` por kill)*
  2. **Consistência Mole:** terminar vivo mantendo `>= 50%` de HP → `+₵1.300`
  3. **Mole, Mas Vivo:** terminar a corrida vivo com `<= 25 HP` → `+₵1.800`
  4. **Sobremesa no Top 8:** terminar vivo entre os 8 primeiros → `+₵1.100`
  5. **Esquiva Macia:** desviar de `3+` perigos (óleo/mina/destroço) e chegar vivo → `+₵1.250`
  6. **Entrega Sem Susto:** terminar todas as voltas vivo sem levar dano de mina → `+₵1.150`

---

### 2. IFode
- **Segmento:** Aplicativo de Delivery
- **Slogan:** *"Você pede. Alguém se fode"*
- **Fama mínima:** `0` | **Duração:** `3 corridas` | **Luvas:** `₵450` | **Multa:** `₵300 / corrida restante`
- **Identidade:** **Seguro Sádico, Caos & Entregas**
- **Pool de Cláusulas Roguelike:**
  1. **Entrega Mortal:** se o seu piloto **morrer** após a Volta 1 → `+₵1.500` *(se sobreviver → `+₵500`)*
  2. **Gorjeta Explosiva:** `+₵450` por cada **Mina** solta na pista + `+₵600` por kill
  3. **Frete Relâmpago:** terminar vivo no Top 5 → `+₵1.400`
  4. **Entrega Aérea:** receber *Sponsor Drop* (`+₵2.500`) **OU** disparar `250+` balas (`+₵850`)
  5. **Alguém se Fodeu:** `+₵300` por cada morte total ocorrida no grid naquela corrida
  6. **Entregador Guerreiro:** levar `15+` acertos e ainda cruzar a linha vivo → `+₵1.350`

---

### 3. Almost Correct
- **Segmento:** Empresa de Calçado
- **Slogan:** *"Just use it"*
- **Fama mínima:** `0` | **Duração:** `4 corridas` | **Luvas:** `₵550` | **Multa:** `₵300 / corrida restante`
- **Identidade:** **Custo Baixo, Exploração & Carro Castigado**
- **Pool de Cláusulas Roguelike:**
  1. **Fábrica Feliz:** correr usando *Ração Industrial Barata* e terminar vivo → `+₵1.350`
  2. **Quase Lá:** terminar exatamente em `2º`, `3º` ou `4º` lugar → `+₵1.600`
  3. **Just Shoot It:** disparar `300+` balas de metralhadora na corrida → `+₵1.200`
  4. **Sola Gasta:** largar com carro avariado (`< 80% HP`) e cruzar a linha vivo → `+₵1.750`
  5. **Ritmo de Linha de Produção:** terminar vivo no Top 6 → `+₵1.200`
  6. **Equipe Econômica:** terminar a corrida sem mortes na equipe e com `<= 1` mina gasta → `+₵1.150`

---

### 4. SmolksGarden
- **Segmento:** Empresa Tabagista
- **Slogan:** *"Lançando fumaça no ar"*
- **Fama mínima:** `10` | **Duração:** `4 corridas` | **Luvas:** `₵650` | **Multa:** `₵350 / corrida restante`
- **Identidade:** **Fumaça, Drift & Sobreviver Fumegando**
- **Pool de Cláusulas Roguelike:**
  1. **Chaminé na Curva:** acumular `6s+` de drift na corrida → `+₵1.400`
  2. **Motor Fumegando:** cruzar a linha vivo com `< 40% HP` → `+₵1.850`
  3. **Pulmão de Ferro:** ativar `1+` *Salvamento por Sorte* e sobreviver (`+₵2.400`) **OU** terminar vivo (`+₵600`)
  4. **Queima de Pneu:** `3s+` de drift + terminar no Top 6 → `+₵1.500`
  5. **Cortina de Fumaça:** usar `2+` minas e terminar vivo → `+₵1.300`
  6. **Fumaça no Holofote:** gerar `1.000M+` de audiência na etapa → `+₵1.600`

---

## 🥈 Tier 2 — Meio de Tabela, Trambique & Combate (Fama `35+`)

### 5. Americontas
- **Segmento:** Empresa Contábil
- **Slogan:** *"Fazemos os números trabalharem a seu favor"*
- **Fama mínima:** `35` | **Duração:** `4 corridas` | **Luvas:** `₵2.200` *(luvas altíssimas!)* | **Multa:** `₵900 / corrida restante`
- **Identidade:** **Luvas Enormes + Cláusulas Contábeis Traiçoeiras**
- **Pool de Cláusulas Roguelike:**
  1. **Balanço Trimestral:** terminar no Top 3 → `+₵2.600` *(fora do Top 3: `₵0`)*
  2. **Abatimento por Sinistro:** se um piloto seu morrer tendo feito `1+` kill ou `1.200M+` de audiência → `+₵2.800`
  3. **Inconsistência Contábil:** se terminar no Top 6, sorteia pagamento "criativo" de `+₵600`, `+₵1.800` ou `+₵3.200`!
  4. **Receita Bruta:** causar `85+` de dano total na corrida → `+₵1.900`
  5. **Dividendos Sangrentos:** `+₵950` por cada kill causado pela equipe
  6. **Auditoria Limpa:** terminar vivo no Top 7 sem sofrer dano de destroço ou mina → `+₵1.800`

---

### 6. Little Tiger
- **Segmento:** Empresa de Apostas
- **Slogan:** *"Seu dinheiro suado. Nosso dinheiro lavado."*
- **Fama mínima:** `35` | **Duração:** `3 corridas` | **Luvas:** `₵1.100` | **Multa:** `₵650 / corrida restante`
- **Identidade:** **Jackpots Tudo-ou-Nada, Sorte & Caos no Grid**
- **Pool de Cláusulas Roguelike:**
  1. **Horário Pagante (Jackpot):** vencer em **1º lugar** → `+₵5.200` *(senão `₵0`!)*
  2. **Carta da Sorte:** ativar *Salvamento por Sorte* vivo (`+₵4.500`) **OU** terminar no Top 5 (`+₵900`)
  3. **Banca do Caos:** `+₵450` por cada morte total ocorrida na corrida *(somente se seu piloto chegar vivo!)*
  4. **All-In na Audiência:** bater `1.600M+` de audiência na etapa → `+₵3.800` *(senão `₵0`!)*
  5. **Dobradinha da Casa:** fazer `2+` kills na mesma prova → `+₵4.200`
  6. **Roleta de Minas:** `+₵600` por cada mina detonada em rival *(ou `+₵350` por mina lançada vivo)*

---

### 7. McDrogas
- **Segmento:** Empresa de Manipulação Genética
- **Slogan:** *"O que os olhos não vê o coração não sente"*
- **Fama mínima:** `40` | **Duração:** `4 corridas` | **Luvas:** `₵1.400` | **Multa:** `₵700 / corrida restante`
- **Identidade:** **Cobaias (Consumíveis), Combate Pesado & Sobrevivência Extrema**
- **Pool de Cláusulas Roguelike:**
  1. **Teste de Laboratório:** usar qualquer **Consumível** antes da prova e terminar no Top 5 → `+₵2.600`
  2. **Dose Letal:** `+₵1.200` por cada kill causado na etapa
  3. **Mutação Agressiva:** causar `110+` de dano total na corrida → `+₵2.400`
  4. **Cobaia Blindada:** sobreviver após sofrer `25+` acertos na prova → `+₵2.500`
  5. **Coquetel de Míssil:** disparar **Míssil** e conseguir `1+` kill na prova → `+₵2.700`
  6. **Batimento Crítico:** cruzar a linha vivo com `<= 20 HP` → `+₵3.000`

---

### 8. Avestruz Senior
- **Segmento:** Investimentos Agropecuários
- **Slogan:** *"Mais que um investimento, um monumento egípcio."*
- **Fama mínima:** `45` | **Duração:** `4 corridas` | **Luvas:** `₵1.500` | **Multa:** `₵800 / corrida restante`
- **Identidade:** **Pirâmide de Kills, Multi-Abates & Rebanho (2 Carros)**
- **Pool de Cláusulas Roguelike:**
  1. **Esquema Piramidal:** `1` kill = `+₵900` | `2` kills = `+₵2.800` | `3+` kills = `+₵5.500`!
  2. **Rebanho Inteiro:** com 2 carros na pista e ambos vivos (`+₵3.200`); com 1 carro no Top 4 (`+₵2.000`)
  3. **Bico no Pódio:** terminar no Top 3 → `+₵2.700`
  4. **Caça ao Faraó:** eliminar um **Piloto Famoso** → `+₵3.600`
  5. **Ovos de Chumbo:** terminar vivo tendo gasto `>= 90%` das balas de metralhadora → `+₵2.200`
  6. **Monumento Sangrento:** gerar `1.400M+` de audiência + fazer `1+` kill → `+₵3.000`

---

## 🥇 Tier 3 — Elite Galáctica & Mega-Corporações (Fama `70+`)

### 9. Deforeston
- **Segmento:** TI e Logística
- **Slogan:** *"Salve os data centers"*
- **Fama mínima:** `70` | **Duração:** `8 corridas` | **Luvas:** `₵4.500` | **Multa:** `₵1.400 / corrida restante`
- **Identidade:** **SLA de Vitórias, Entregas Prime & Constância Milionária**
- **Pool de Cláusulas Roguelike:**
  1. **SLA 99,9%:** terminar no Top 3 → `+₵4.200`
  2. **Entrega Prime:** vencer a corrida em **1º lugar** → `+₵6.000`
  3. **Servidor Estável:** terminar no Top 5 mantendo `> 60% HP` → `+₵3.800`
  4. **Drone da Nuvem:** receber *Sponsor Drop* (`+₵5.000`) **OU** desviar de `4+` perigos vivo (`+₵2.800`)
  5. **Data Center Superaquecido:** causar `130+` de dano + terminar no Top 4 → `+₵4.500`
  6. **Otimização de Frota:** `+₵1.400` por kill + `+₵2.000` se todos os carros da equipe sobreviverem

---

### 10. FaceStonks
- **Segmento:** Rede Social
- **Slogan:** *"Sua privacidade não tem preço. Tem cotação."*
- **Fama mínima:** `75` | **Duração:** `8 corridas` | **Luvas:** `₵5.000` | **Multa:** `₵1.500 / corrida restante`
- **Identidade:** **Mega-Audiência, Celebridades & Showman**
- **Pool de Cláusulas Roguelike:**
  1. **Trend Mundial:** bater `2.000M+` de audiência na etapa → `+₵5.800`
  2. **Criador de Conteúdo:** ativar o traço **Showman** ao fim da corrida → `+₵4.600`
  3. **Cancelamento ao Vivo:** eliminar um **Piloto Famoso** → `+₵5.500`
  4. **Engajamento Máximo:** `7s+` de drift + `1.400M+` de audiência → `+₵4.800`
  5. **Cotação em Tempo Real:** paga `₵2,2` para cada `1M` de audiência gerada pela equipe na prova!
  6. **Close no Pódio:** terminar no Top 3 com *Showcar* ou upgrade de *Estética* → `+₵5.200`

---

### 11. Opaque AI
- **Segmento:** Inteligência Artificial
- **Slogan:** *"Sua criatividade. Nossa inovação."*
- **Fama mínima:** `85` | **Duração:** `4 corridas` | **Luvas:** `₵4.200` | **Multa:** `₵1.600 / corrida restante`
- **Identidade:** **Elite Tecnológica, Domínio Total & Jackpots Supremos**
- **Pool de Cláusulas Roguelike:**
  1. **Alinhamento Supremo:** vencer em **1º lugar** com `1+` kill → `+₵7.500`!
  2. **Treinamento Multimodal:** usar **Míssil + Mina + 250+ Balas** na mesma corrida e chegar vivo → `+₵5.200`
  3. **Zero Alucinação:** desviar de `4+` perigos vivo e terminar no Top 4 → `+₵4.800`
  4. **Estado da Arte:** liderar a corrida em audiência **OU** em dano causado → `+₵5.600`
  5. **Scaling Law:** `+₵1.800` por kill *(e `+₵2.000` de bônus se fizer `2+` kills!)*
  6. **Caixa-Preta (Black Box):** se terminar no Top 5, aplica multiplicador aleatório (`1,5×` a `2,5×`) sobre a Cota de TV da etapa!
