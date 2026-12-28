# Abertura e botões — alpha.115

Data: 2026-11-05. Cinnamon 6.6.9/X11. Instalada e carregada.

## O que mudou

- A abertura prepara o estado em cache uma vez. Leituras de brilho, teclado,
  mídia, impressoras e DDC começam numa chamada única depois do primeiro paint;
  fechar cancela essa chamada se ela ainda não executou. Não há consulta por frame.
- Cartões reaproveitam as medidas Pango quando texto, largura, densidade, fonte,
  escala e vínculo com o stage permanecem iguais. A altura natural fica separada
  da altura compartilhada da grade, permitindo que uma linha encolha novamente.
  Atualizações com o mesmo texto não reescrevem seus atores de texto.
- A paleta não reaplica a mesma cor secundária. O foco neutro colocado pelo
  Cinnamon no contêiner do menu não é transferido novamente para o root;
  cliques nos botões continuam limpando seu destaque anterior.
- Reabrir a página inicial respeita o cache existente de 15 segundos da fila.
  Entrar na lista, clicar em Atualizar e receber eventos do CUPS continuam
  solicitando uma leitura nova.
- Os quatro controles do rodapé mantêm sua área clicável e rótulo; a superfície,
  hover, pressionamento e foco ficam no círculo de 40 px em volta do ícone.
  O contêiner externo força fundo transparente e ausência de sombra, porque o
  tema Zorin ativo tinha regras antigas que recolocavam uma placa retangular.
  As cores e demais configurações do tema foram preservadas.
- Abrir e ações anunciadas pelos aplicativos usam fonte, altura e espaçamentos
  iguais. A largura acompanha o texto, com limite no cartão e reticências para
  títulos extensos; não há mais ação esticada de uma borda à outra.

Nenhuma dependência ou preferência adicional. Permissões e execução das ações
continuam com os serviços nativos.

## Desempenho medido

Cinco amostras por execução; a tabela usa a mediana das quatro posteriores à
primeira. Animação desativada para medir trabalho de abertura e primeiro paint.
Um heartbeat de 16 ms registra o bloqueio observado no loop do Cinnamon.

| Cenário | Abertura antes | Depois | Primeiro paint antes | Depois |
| --- | ---: | ---: | ---: | ---: |
| Popup isolado, alpha.114 → alpha.115 | 66,3 ms | 12,0 ms | 123,0 ms | 28,5 ms |
| Instância instalada, alpha.113 → alpha.115 | 155,5 ms | 77,5 ms | 326,7 ms | 148,7 ms |

O popup isolado não captura entrada, portanto seus números não representam a
abertura completa do menu instalado. As medições da instância real ocorreram
em horários diferentes, sem isolar a carga da máquina; não comprovam redução
global de CPU nem garantem os mesmos tempos em outro hardware.

A instrumentação confirmou que o clique não chama mais helpers de impressão/DDC
antes do primeiro desenho e que há uma atualização geral, em vez de duas, no
caminho síncrono. As chamadas de fit dos cartões nesse caminho caíram de 55 para
22 no teste controlado; chamadas com geometria inalterada reutilizam as medidas.

Ainda existe custo nativo. Na última execução instalada, as três últimas
aberturas levaram 73,9/81,2/72,9 ms no trecho síncrono. A primeira após recarregar
levou 535,9 ms, dos quais cerca de 408,7 ms ficaram na chamada nativa de exibição
do ator; a segunda também apresentou aquecimento. Não considerar a travada
integralmente eliminada. Nas amostras estáveis, exibição, foco e captura modal do
Cinnamon ainda respondem pela maior parte do custo. Essas operações foram
mantidas para preservar teclado, captura de entrada e fechamento nativo.

## Verificações

- `npm run check`: TypeScript e build aprovados; 61 arquivos de testes JavaScript
  aprovados e 71 testes Python, com três ignorados.
- Regressões de abertura única, consultas após paint, cancelamento antes/depois
  dele, ausência de consultas por frame, expiração da fila e cache de medidas.
- Invalidação por texto/fonte/escala/stage e redução da altura compartilhada;
  navegação, mídia, múltiplas instâncias e demais regressões existentes aprovadas.
- Geometria em 320/430 px e fontes normal/135%, incluindo ação com título extenso.
  Abrir e a ação do aplicativo têm a mesma altura e fonte, com largura natural.
- Verificação adicional no ThemeContext real do Zorin: marcador css-labels igual
  ao original, fundo externo com alpha zero, ícone quadrado com raio circular,
  hover mais visível e foco restrito ao círculo. Tab e Escape reais aprovados,
  mantendo o foco neutro nativo na abertura.
- Preferências byte a byte idênticas, tema/atores/sinais restaurados e nenhum
  fixture ou instrumento de teste permanente. As primeiras tentativas com tema
  clonado foram descartadas; a validação final de foco/rodapé não clona o tema.
- Atualização pelo fluxo transacional já existente: 19 arquivos conferidos por
  hash, instâncias, painel, layout dos monitores e estado dos controles preservados.
  Sem novos erros JavaScript/críticos na janela da instalação final.

Evidências em `verification/alpha115/`: `check.log`,
`compiled-before-final.json`, `compiled-after-final.json`, `installed-before.json`,
`installed-final.json`, `installed-native-signals.json`,
`native-ui-before-focus.json`, `native-focus-theme.json` e `final-install.json`.

Backup anterior à atualização da alpha.113:
`~/.local/state/control-center/backups/20261105-173748-9c6c52c9`.
Backup anterior ao refinamento final:
`~/.local/state/control-center/backups/20261105-175637-340364ac`.

## Limites

Não foram executados desligar, bloquear, encerrar sessão, conectar, imprimir,
montar ou ejetar. Houve apenas as leituras normais de abertura dos serviços.
Na página inicial, sem evento do CUPS, a fila pode manter a última leitura por
até 15 segundos; a lista e Atualizar continuam forçando uma consulta.
Orca, Wayland, outros temas e HiDPI físico não foram validados nesta rodada.

[Rodapé no tema real](../../verification/alpha115/footer-native-idle.png)
· [Hover](../../verification/alpha115/footer-native-hover.png)
· [Foco](../../verification/alpha115/footer-native-focus.png)
· [Ações compactas](../../verification/alpha115/normal-notifications-320.png)
