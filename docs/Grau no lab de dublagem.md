
Cara, bora dar um grau nesse lab de dublagem aí, to achando tenebroso essa ui. Eu fico confuso pra caramba, eu quero um lab para gerar as vozes e já aplicar no jogo. Mas quero ter todo o cuidado para não ferrar o bagulho e a interface não tá ajudando, então bora melhorar ela.

Acho q temos que estruturar nessas partes

- Falas
- Bibliotecas de nomes
- Adicionar Novas Falas
- Adicionar Novos Nomes
- Mixagem
- Personagens
- Testes de voz

Fico aberto a sugestões, isso aqui é só um direcionamento, mas as vezes você consegue fazer uma arquitetura melhor.

Para interface vamos separa melhor as coisas. No topo, só ação de trocar linguagem, salvar no navegador, salvar no jogo, restaurar do jogo, exportar json e exportar zip. Tudo com um pop-over explicativo do que a ação faz ou com dupla checagem.

Exemplos:

Opção salvar no jogo.
"Os arquivos serão salvos no jogo e já estarão disponíveis para versão. A partir daqui esse será o ponto de restauração"

Restaurar do jogo.
"Reseta todas as alterações feitas pelos arquivos atuais do jogo"

Sacou?

Um menuzinho lateral separando as partes.

## Falas:

Um tabelão, painel, com todas as falas do jogo, narrador, comentarista e futuros pilotos, comentários pós corrida de aliens, falas dentro da loja de carro e por aí vai.

Opção de poder filtrar por, narração, comentário narrativo, falas de pilotos e por aí vai, o que não tem já deixa preparado para entrar.

Subfiltro por acontecimentos.

Nos itens da tabela eu consigo ouvir o audio sozinho e opção de diálogo que abre um pop-over com as outras falas que estão encadeadas, tipo narração do comentário, alternativas, podendo ouvir em sequencia ou separado.

Opção de editar, que será a mesma tela de nova fala porém já preenchida (aqui digo somente modelo de tela).

## Bibliotecas de nomes:

Aqui a mesma coisa, com um painel onde posso listar todos os nomes, titulos e futuros audios modulares.

Opção de poder filtrar por nome de equipe, titulo e outros futuros. 

Atalho para adicionar um novo, vai para o adicionar novo nome.

Nos itens posso ouvir o audio direto, ou ver um dialogo (aqui acho q até pode carrega um audio aleatório que possa ter esse titulo, ou esse nome). E opção de editar indo para adicionar novas falas porém já preenchido mesmo esquema das falas

## História e Personagens de referência

Aqui é basicamente a referência para quando eu for utilizar a ia eu poder pedir para gerar baseado nisso. Ou aqui tem alguma função diferente que eu não consegui compreender?

Opção de escrever sobre o universo para referência.

Painel para selecionar personagens e definir guia de personalidade, humor, background e o principal, o prompt de orientação padrão para geração de falas.

No início teremos o Narrador e o Comentarista apenas.

Mas já deixar preparado para arquétipos de pilotos, chefes de equipes, funcionários de lojas. 

Acho que isso aqui é até legal para gerar a wiki do jogo, não que precisa ser gigante agora, mas pode ser onde eu concentro as informações então as vezes nem é só um laboratório de dublagem.

Quando foi feita essa parte, o que você pretendia usar nela?

## Mixagem

Aqui eu quero poder:
- Mixar as frequencias de fala do narrador, comentarista, futuramente pilotos.
- Controlar intensidade dos filtros de audio como radio, metalizado do narrador. 
- Nível de redução da música do barulho dos motores.
- Controlar volumes individuais por personagens

Queria um botão de equalização geral também, ou não sei, nivelação ou normalização de audio, para todos terem mais ou menos o mesmo volume e assim os controles por personagens ficarem legal e não correr o risco de uma fala de um mesmo personagem distoar.

## Novas falas ou editar de fala

### Novas falas

Primeira opção, escolher se é narração de corrida, fala de piloto, fala de chefe de equipe e por assim vai.

#### Se narração:

- Definir acontecimento
- Escolher se é narrador ou comentarista
- Escrever legenda
- Gerar audio
- Importar audio
- Adicionar ao lote de geração
- Controlar peso? (tem isso por fala, colocar uma explicação já baseado na regra atual, bem didático)
- Intervalo (o que é?)
- Emoção (serve para o que?)
- Vínculos ou encadeamentos:
	- Carregar falas do mesmo acontecimento

#### Se piloto
- ainda a definir, mas praticamente a mesma da narração

#### Outros a definir

### Editar falas
- Carregar tudo sobre a fala
- Travar edições que prejudicariam o funcionamento, ex, é uma fala de encadeamento de outra, ou seja, não posso alterar o acontecimento.

### Excluir falas


### Observações:
- Id de falas poderia ser automático somente para consulta mesmo? Não sei se tem a necessidade de editar, poderia gerar algum problema, talvez se eu exlcuir a fala br01, a próxima que gerar e só ter a partir da 02, talvez possa preencher. Até pq o peso é controlado fora né? ou não?


## Novos nomes ou editor de nome

### Novos nomes

Primeira opção de selecionar se é titulo ou se é nome de equipe, equipe sempre vai para editar por ser fechado

#### Se título
- Selecionar acontecimento
- Escrever legenda
- Gerar audio
- Importar audio
- Adicionar ao lote de geração
- Testar com fala aleatoria

### Editar nomes

#### Se título, carregar dados.

#### Se equipe:
- Selecionar equipe
- Gerar audio
- Importar audio
- Adicionar ao lote de geração
- Testar com fala aleatoria

### Dúvidas?

Será que eu já poderia meter a gestão de títulos aqui? Será que eu poderia já meter a gestão de equipes aqui, pode já acrescentar as logos, lore da equipe, definir Aliens donos de equipes padrão, nome dos Aliens? 

## Testes de voz:
Aqui é onde a brincadeira acontece, carregar as vozes padrão, onde podemos testar novas gerações, onde você vai jogar os bagulho que você cria. Vou precisar do espaço quando for definir as vozes dos pilotos, dos aliens, então é definir aqui antes de ir para a criação das legendas

## Limpeza geral!

Bora fazer um limpa top, pode tirar qualquer voz que não é o Algenib Original e o Fenrir, que são os únicos que estamos usando por enquanto. O resto pode ir pro saco

Pensa aí uma interface legal, pq tá foda...


