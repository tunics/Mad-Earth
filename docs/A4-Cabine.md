# A4a–A4c · Cabine de transmissão

No Sandbox, abra **Dublagem**. A aba **Audição** toca os arquivos locais sem usar a API. Compare as tomadas de Algenib em **Comparar as três**. A opção **Usar meio-sussurro na corrida** só afeta a resposta da segunda volta. Use **Editor avançado** para editar ou importar falas. Escolha **Largada** ou **Armas liberadas** e compare Fenrir e Puck. O botão **Ouvir diálogo** respeita a preferência por Puck nas falas que têm as duas versões. Algenib faz o comentarista. Na corrida, o microfone abre os controles de frequência, vozes, legendas e redução da música e dos motores.

## Oficina de roteiros · PT-BR

O lote 01 em game/src/audio/cabin.json reúne as regras da lore, as fichas e 48 roteiros. Fenrir interpreta o alienígena. Algenib interpreta o sintético. O efeito digital fica no comentarista. A gravação em meio-sussurro está disponível em weapons_4. Puck e a tomada sombria continuam no laboratório.

Em **Personagens**, ajuste as fichas. Em **Roteiros**, filtre por evento e estado, edite e aprove cada conjunto. A resposta pode ficar vazia. A primeira fala precisa funcionar sozinha porque a corrida pode interromper o diálogo. Uma edição no texto devolve o conjunto a Pendente.

As edições ficam no armazenamento local do navegador. Exporte tudo para preservar a revisão fora dele. A exportação dos aprovados inclui as fichas. O gerador lê os campos voice e style para a interpretação. Os demais campos orientam a escrita. Não há geração automática de texto no app.

Prévia offline a partir da pasta game, usando o JSON exportado no caminho indicado

    node scripts/generate-race-voices.mjs --batch cabine-aprovados.json

A prévia imprime só os aprovados no formato de catálogo. A opção adicional --generate solicita síntese paga. A publicação no catálogo da corrida é uma etapa separada. Não substitua o catálogo inteiro pela prévia.

## Acrescentar falas

1. Escolha um evento e clique em **Nova fala**. Defina a legenda, um ID exclusivo e o personagem.
2. Importe um MP3, WAV ou OGG, ou deixe a fala só com legenda. Alterar o texto mantém a gravação vinculada. Para mudar o que se ouve, substitua o áudio.
3. Para um diálogo, cadastre a resposta do comentarista e marque-a na fala do narrador. Também é possível sortear de um grupo inteiro. Se mudar um ID, atualize as referências.
4. Use **Verificar catálogo e áudios**. O laboratório detecta IDs repetidos, referências ausentes, arquivos incompatíveis e começos muito baixos. Ele preserva o arquivo importado.
5. **Salvar neste navegador** ativa uma cópia local na próxima corrida, por idioma e origem. Essa cópia tem precedência sobre futuras alterações em disco. Use **Restaurar catálogo do jogo** para apagar a cópia local desse idioma.
6. Para distribuir, exporte o ZIP e extraia na pasta do idioma em `game/public/audio/voice/`. Faça backup antes de substituir o catálogo. O botão JSON exporta apenas o roteiro.

Também dá para editar diretamente `broadcast.json`. Em `pt-BR/narrator/` coloque, por exemplo, `sucata.mp3`. Acrescente ao array `kill` do catálogo em `pt-BR/` o objeto abaixo.

```json
{
  "id": "sucata",
  "speaker": "narrator",
  "text": "Atenção, compradores de sucata!",
  "audio": "sucata.mp3",
  "weight": 1,
  "volume": 0.9,
  "cooldown": 20,
  "conditions": { "weapon": "missile" },
  "responses": ["kill_6"]
}
```

Os arquivos do comentarista ficam em `commentator/`. Use o mesmo ID nas traduções. O catálogo inglês experimental oferece apenas legendas. O jogo não chama serviços de geração durante a corrida.

## Gatilhos

- O lote inicial cobre `start`, `weapons`, `kill`, `multi`, `famous`, `lucky`, `final` e `finish`.
- Há espaços para `poor` (crise na carreira), `underdog` (equipe de nível 8 ou superior assume a ponta após a primeira volta), `oil`, `wreck_hit`, `drop`, `idle`, `survivor` e `end`. Para comentário espontâneo, use `idle` com o comentarista.
- O diretor observa apenas a corrida ao vivo. Prioriza marcos e bandeirada, agrupa eliminações próximas, descarta reações atrasadas e não depende do replay. A velocidade de reprodução da voz é fixa.
- Condições disponíveis em conjunto incluem `track`, `team`, `driver` e `personality` pelos IDs internos, `weapon` (gun, mine, missile quando identificável na causa da eliminação), `position`, `lap` (número ou "final"), `hpBelow` (fração de 0 a 1), `killsAbove`, `cashBelow` (carreira), `isChampion`, `isFamous` e `isPlayerTeam`. O contexto é o piloto do evento ou o líder. A posição é estimada pelo progresso no instante do anúncio.
- `weight` vai de 0 a 100 e zero retira a fala do sorteio. `volume` multiplica o nível de voz de 0 a 2. `cooldown` usa segundos. `emotion` e `intensity` reservam dados para expressões futuras.

## Produção

Em `game`, `npm run voices:race -- start_1` gera WAVs ausentes para um ID do catálogo PT-BR pelo Gemini TTS com a chave local. Sem IDs, processa todas as entradas WAV compatíveis que faltam. O serviço pode consumir créditos. Os nomes gerados aceitam letras ASCII, números, hífen e sublinhado. Para uma regravação, use outro nome de arquivo. Os originais são preservados.

Use `node scripts/test-voices.cjs` para testar o lote experimental, o empacotamento e a seleção em três velocidades com reprodução simulada. O teste de arquivos pressupõe os WAVs do lote inicial. Use `node scripts/test-sfx.cjs` para conferir os efeitos de pista.

## Biblioteca de nomes e variantes PT-BR

Em Dublagem → Roteiros, mantenha uma chamada integral e escreva uma variante do narrador com uma variável por vez. Use {team} para o nome da equipe, {title} para o título completo, incluindo o artigo. O contexto vem do piloto associado ao evento. Evite presumir vitórias anteriores ou causas de morte. Os títulos de mecânico ficam disponíveis para consulta, fora da síntese de corrida.

Em Biblioteca de nomes, escolha um nome e um roteiro. Escolha o gênero e ajuste pronúncia, artigo de títulos invariáveis e pausa (65 ms iniciais). O texto exibido independe da pronúncia. Testar arquivo associa um áudio temporário ao fragmento até sair da aba. Ouvir montagem usa esses testes ou arquivos da pasta narrator. Os clipes são unidos em memória com fades de 3 ms. Se o piloto não tiver título conhecido ou faltar um clipe, a corrida usa a chamada integral e a legenda correspondente.

Para conferir somente a vitória da Blessed Slaughter e a eliminação do Ceifador, aprove os roteiros br01_finish_1 e br01_kill_3 e exporte os aprovados. Na pasta game, a prévia a seguir não usa rede.

    node scripts/generate-race-voices.mjs --batch cabine-aprovados.json --pilot

A prévia limita o catálogo às duas chamadas do Fenrir, sem respostas. Omita --pilot para conferir o lote aprovado inteiro. A contagem de arquivos ausentes inclui as chamadas genéricas. Antes de publicar, mescle o catálogo da prévia com broadcast.json pelos IDs e confira os arquivos no editor. Os nomes dos fragmentos derivam do texto falado. Não renomeie os clipes manualmente.

## Flexão dos títulos · revisão 2

O catálogo preserva a chave antiga da carreira para a exclusividade do título. Cada família tem um ID estável e uma forma compartilhada ou duas variantes M/F. A interface e a narração consultam a mesma família. O idioma inglês tem referências de tradução, sem áudio publicado. Apelidos personalizados sem correspondência usam a chamada genérica.

Escreva a variável de título como sujeito, por exemplo “Olha só! {title} vai de base!”. Evite vocativo, artigo externo, contração ou resposta que presuma gênero. O gerador deduplica pela fala completa. Os títulos de mecânico ficam fora da síntese da corrida. Na primeira atualização da cabine, os clipes de nomes usados pelos modelos ativos são pré-carregados para o grid, em cache separado.

Os rascunhos anteriores à revisão 2 precisam ser revisados e exportados novamente. O teste --pilot inclui as duas variantes do Ceifador e a equipe Blessed Slaughter, se esses dois roteiros estiverem aprovados.

## Novas tomadas no servidor local

No Vite de desenvolvimento em localhost, abra Dublagem → Audição → Regenerar ou Regenerar em lote. Salve as edições pendentes antes de entrar. A chave GEMINI_API_KEY ou GOOGLE_API_KEY vem do .env local. A versão distribuída não oferece geração.

Cada item confirmado faz uma requisição paga. Ajustes de interpretação são instruções vocais. A fila espera pelo menos 12 segundos entre inícios de pedidos e para em caso de erro. Parar a fila não cancela o pedido já enviado. Compare as duas versões antes de aprovar e exporte o ZIP no Editor avançado para publicar. Aprovar grava no navegador. Os originais no disco continuam intactos. As tomadas ainda não aprovadas ficam apenas na memória desta tela.

A cabine inclui reações específicas a mísseis, rajadas e minas. O óleo pode ser comentado uma vez por prova. O comentarista também pode iniciar uma conversa.

Teste local do servidor sem consumir créditos com node scripts/test-voice-takes.mjs a partir de game.
