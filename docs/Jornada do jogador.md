# Jornada do Jogador — Fluxo Consolidado (Fase 3: Manager)

Documento consolidado com a experiência passo a passo de **MAD EARTH GRAND PRIX**, incorporando todas as regras fechadas nos Casos 1 a 9.

> Referências complementares: [[FASE_3_ESPECIFICACAO]], [[Patrocinadores]], [[Equipes e Aliens]], [[Os humanos]] e [[Skills do mundo]].

---

## 1. Tela Inicial
- Apresentação estilo *Rock n' Roll Racing*: visual marcante, trilha de rock pesado e efeitos sonoros retrô de seleção (`"piu piu"`).
- Opções principais: **Novo Jogo**, **Continuar Carreira** (save automático no navegador + exportar/importar `.json`), **Modo Corrida Avulsa / Laboratório** e controles de **Música / Volume / Mudo**.
- **Trilha Sonora de Corrida & Menus:** 3 faixas iniciais (*80's Heavy Metal*, *Blues Rasgadão* e *Stoner Rock / Doom Metal*) geradas em Web Audio e já preparadas para substituição automática por `.mp3/.ogg` em `game/public/music/`.

---

## 2. Novo Jogo & Seleção de Equipe
- **Introdução curta com botão Pular** — apresenta a guerra iniciada pelos humanos, a catástrofe nuclear e a criação dos reality shows pelos sintéticos e seus aliados. O *Mad Earth Grand Prix* coloca o jogador no comando de uma equipe alienígena. A abertura segue [[Lore e Introdução narrativa do jogo]].
- **Seleção das 10 Equipes Alienígenas (10 Níveis de Dificuldade):**
  - Exibe **3 equipes recomendadas em destaque** (*Nível 1 Fácil: `Blessed Slaughter`*, *Nível 4 Médio: `Kafka Logistics`*, *Nível 10 Hardcore: `Dent Garage`*) + botão para **expandir todas as 10 equipes**, cada uma com seu magnata alienígena caricato e **barra visual de dificuldade (1 a 10)**.
  - **Economia ancorada na Fama (sem passivas arbitrárias):** o dinheiro inicial e a **Fama inicial** escalam gradualmente do Nível 1 (caixa para 2 carros top cheios de upgrades e patrocínios de elite) até o Nível 10 (caixa na raspa, mal dando pro pior humano + carro pelado).
  - **Personalização exclusiva:** apenas o **Nível 10 (`Dent Garage`)** permite editar nome, sigla e cores da equipe.

---

## 3. Abertura da Temporada (Mercado, Loja de Carros & Patrocínio)
Cada tela administrada por um alienígena exibe o respectivo **Alien Caricato** no canto com balão de fala temático (Vendedor de Carros, Leiloeiro trambiqueiro, Representante de Patrocínio, Gerente de Base).

### A) Mercado de Humanos & Mini-Leilão
- **Escassez:** a safra exibe aproximadamente `vagas abertas no grid + ~5 humanos extras`.
- **Top 3 em Leilão:** os 3 destaques da janela vão a leilão em turnos contra os outros 9 aliens (que respeitam seus próprios caixas e personalidades). O restante fica disponível em compra direta.
- **PP separado de Fama (estilo *Gran Turismo*):** cada card exibe o **PP (Pontos de Performance)**, **Fama**, **Idade** e **Preço** — clicando no humano abrem todos os atributos detalhados (`VEL`, `CUR`, `PRE`, `EST`, `ATK`, `SOB`, `CAR`, `SOR`, `FAM`, `MEC`), traço permanente e histórico completo.
- **Retratos procedurais únicos & diversidade livre:** geração procedural por *seed* combinando tons de pele, formatos de rosto, cabelos, barbas, batom, brincos, óculos, tatuagens e macacão na cor da equipe *(aliens não ligam para gênero — tudo combina livremente)*. Sobreviver com `<= 15 HP` adiciona cicatrizes/curativos permanentes; ganhar **Título Único** libera moldura dourada.
- **Idade e Envelhecimento:** humanos surgem a partir dos **18 anos** (com atributos balanceados pela idade), envelhecem **+1 ano por temporada**, e entre **80 e 110 anos** podem morrer de velhice natural.
- **Banco Histórico Eterno (`worldHumans`):** todo humano que já apareceu no universo fica registrado para sempre (equipes por onde passou, carros, vitórias, kills, títulos, rivalidades). Pode ser vendido na pós-temporada (por `70%` do valor de mercado — desconto de `30%` do mercado trambiqueiro) e até **recomprado** no futuro caso ganhe fama em outra equipe!

### B) Loja de Carros & Mecânico Inicial
- Apresentada pelo **Alien Vendedor de Carros** com os 4 arquétipos (`Padrão`, `Interceptor`, `Tanque`, `Showcar`).
- Compra totalmente livre (equipes de 2 slots podem comprar 1 ou 2 carros/humanos conforme estratégia; se gastar mal e ficar travado, faz parte do management).
- **Mecânico inicial:** toda equipe recebe um **mecânico humano básico** junto com o 1º carro (com nome, retrato, idade e atributos).
- **Liberdade total Piloto ↔ Mecânico:** qualquer humano do elenco pode ser alocado livremente como **Piloto**, **Mecânico**, **Reserva** ou **Dupla Função (Piloto + Mecânico)**.
- **Upgrades iniciais (se sobrar caixa na abertura):** *Mais Balas* (dentro de teto calibrado), *Reforçar Blindagem* e *Adicionar Estética*.

### C) Escolha de Patrocinador (Sistema Roguelike)
- Antes da 1ª corrida, o jogador escolhe **1 das marcas desbloqueadas pela sua Fama** (catálogo de 11 marcas satíricas em [[Patrocinadores]]).
- Ao assinar, recebe as **Luvas iniciais** da marca; o contrato dura **3, 4 ou 8 corridas** (com **multa** em caso de rescisão antecipada).
- **Antes de cada corrida:** a marca ativa sorteia **3 cláusulas Roguelike** do seu deck temático e o jogador escolhe **1** para valer naquela etapa!

---

## 4. Corrida 3D (8 Etapas • 4 Voltas Padrão)
- O jogador acompanha seus humanos ao vivo na pista 3D isométrica (4 circuitos temáticos), podendo alternar câmera, velocidade (`1x/2x/4x`), **Modo Espectador** ou **Modo Camarote** (gatilho remoto de armas a partir da Volta 2).
- **Sem reposição externa durante a temporada:** quem morre desfalca a equipe na temporada (só podendo escalar alguém que já esteja no seu elenco/oficina, como reserva ou mecânico).
- **Extras planejados (Fase 3C / Polimento):**
  - Apostas rápidas na Volta 1 (em qualquer piloto do grid).
  - Intervenções pontuais de Camarote (*Adrenalina / Choque Neural*).
  - Mini-TV de melhores momentos / replay em câmera lenta.

---

## 5. Pós-Corrida

### Se o piloto sobreviveu
1. **Tela de Resultado & XP Manual:** apresenta piloto, carro, HP restante e os **Pontos de Evolução (XP)** ganhos para o jogador distribuir manualmente nas 7 skills treináveis (`Sorte` fixa; `Fama` orgânica). Se bateu marco raro, abre a escolha de **Título Único**.
2. **Provocações dos Rivais:** donos alienígenas das equipes rivais reagem ao que aconteceu na pista (caçoando se venceram/mataram seu piloto, ou aparecendo **putões** se você explodiu um humano deles!).
3. **Pagamento:** recebe **Cota de TV** (baseada na Fama da Equipe + audiência) + bônus da **Cláusula Roguelike** do patrocinador (se cumprida), descontando custos fixos da etapa (**caixa negativo é permitido durante a temporada**).

### Se o piloto morreu
1. **Tela de Luto & Memorial:** mostra retrato em P&B/sépia, histórico completo (corridas, kills, vitórias, fama, causa da morte) e envia o humano para o **Memorial**.
2. **Pagamento da etapa:** recebe a **Cota de TV** baseada na Fama Total da Equipe (e eventual cláusula de seguro/morte, se ativa).
3. **Carcaça do carro & Substituição interna:**
   - O carro explodido perde integridade estrutural permanente naquela temporada — pode ser reconstruído com custo alto respeitando o **teto de HP decrescente por explosão** (`80% → 60% → 45% → 30% → 20% → 10%`).
   - Se a equipe ainda tiver outro humano (reserva ou **o próprio mecânico**), pode colocá-lo no volante! *(Se o mecânico correr e arrumar o carro ao mesmo tempo, o conserto tem eficiência reduzida; se um piloto largar com `<= 30%` de HP e cruzar vivo, conquista marco de Título Único!)*
   - Se a equipe ficar **sem nenhum humano vivo**, para de receber patrocínio/Cota de TV e pode assistir ou simular o resto das etapas até a Pós-Temporada.

---

## 6. Sede da Equipe (Desbloqueada após a 1ª Corrida)
Entre uma etapa e outra, o jogador administra **3 salas principais**:

### 🔧 Oficina
- **Conserto opcional do carro:** HP persiste entre etapas — o jogador escolhe pagar para reparar até o teto atual da carcaça ou **arriscar correr avariado**.
- **Upgrades com *trade-offs* e Tiers (1 / 2 / 3):** *Mais Balas*, *Blindagem*, *Estética*, *Motor/Turbo*, *Chassi/Pneus*, *Rack Extra de Míssil/Mina* e *Cabine Ergonômica*.
- **Gestão do Mecânico:** qualquer humano pode ser designado à Oficina; trabalhando lá, sua skill `Mecânica` evolui **automaticamente** por corrida, destravando Tiers maiores e reduzindo penalidades de *trade-off*.

### 🛏️ Alojamento
- **Upgrade permanente de bem-estar** (`Jaula Metálica` → `Beliche Simples` → `Dormitório Terráqueo` → `Suíte VIP Holográfica`): reduz trauma (*Medroso*), melhora recuperação e valoriza humanos para venda.
- **Consumíveis pré-corrida (1 etapa):** *Trevo de 4 Folhas* (`+3 Sorte`), *Visita da Família* (`+4 Sorte` e cura *Medroso*), *Energético Alienígena* (`+8 Estamina`), *Entrevista no Holofote* (`+25% Audiência`).

### 💼 Escritório
- **Custos fixos por corrida:** controle de nível de **Rações** (*Industrial Barata*, *Padrão*, *Dieta Premium*), custo de **reposição de munição** (escala com upgrades) e manutenção de estruturas.
- **Patrocínios:** acompanhar contrato atual, rescindir pagando multa ou assinar nova marca quando o contrato acabar.
- **Memorial Completo & Histórico da Franquia:** corridas, vitórias, campeonatos, piloto mais bem-sucedido e dossiê completo de cada humano morto ou vivo.
- *(Futuro / Fase 3C: Centro de Treinamento, Estética Automotiva, Marketing e Loja de Gifts.)*

---

## 7. Pós-Temporada, IA das Rivais & Game Over
1. **Encerramento:** classificação final de Pilotos e Equipes, premiação oficial (Campeão Vivo, Equipe Campeã, Esportivo, Audiência, Maior Assassino) e tela *Em Memória* dos mortos do ano.
2. **Envelhecimento:** todos os humanos vivos envelhecem **+1 ano** (com verificação de velhice natural entre 80–110 anos) e nascem novos humanos (`mortos + margem aleatória`).
3. **Janela de Pós-Temporada:** abre o **Mercado/Leilão de Humanos** (compra, venda com `-30%`, recompra de antigos pilotos e contratação de reservas), **Loja de Carros** (trocar carro, comprar chassi novo sem dano estrutural ou comprar **2º slot de garagem**) e gestão completa da Sede.
4. **IA Econômica das 9 Equipes Rivais:** cada equipe rival administra caixa, fama, reparos, upgrades, leilão e compras conforme sua personalidade.
   - Se uma equipe rival **falir**, mantém o nome/identidade clássica e um dos **10 Aliens Sobressalentes** assume a administração (com histórico registrado). *(Na Fase 3C, equipes falidas também poderão ir a **Leilão de Aquisição** para qualquer equipe — inclusive o jogador — comprar até `+1` equipe-satélite!)*
5. **Continuação & Game Over:**
   - **Continuação infinita:** o jogo segue Temporada `1 → 2 → 3 → ...` indefinidamente.
   - **Game Over:** se ao fechar a pós-temporada (mesmo podendo vender bens) você **não tiver dinheiro para colocar ao menos 1 humano e 1 carro** na próxima temporada, sua franquia fecha com relatório histórico completo da carreira.
