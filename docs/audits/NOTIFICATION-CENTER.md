# Central de notificações — alpha.108

Data: 2026-10-27. Cinnamon 6.6.9/X11. Implementada e instalada.

## Comportamento

- Sino entre bateria e configurações, com contador do histórico, limite visual
  99+ e indicação de importância conforme a urgência nativa. O contador não
  representa mensagens não lidas; abrir ou fechar o cartão preserva os avisos.
- Cartão flutuante como menu filho do Cinnamon, no mesmo PopupMenuManager.
  Há somente um grab modal; posição e rolagem respeitam a área útil do monitor.
- Fonte, ícone nativo quando disponível, horário, título em até duas linhas e
  corpo em até quatro linhas, com reticências. O texto não é interpretado como
  markup. Ação padrão e botões disponíveis são delegados aos objetos originais.
- Dispensar um item ou limpar o histórico destrói os avisos nativos com a razão
  DISMISSED. O applet original acompanha a alteração, e as dispensas feitas nele
  também atualizam a central. Nenhum ator de notificação é movido ou reaproveitado.
- Antes de abrir aplicativos, os dois menus liberam seu grab. Durante transições
  SHOWING/HIDING, a ação aguarda o estado seguro, com prazo de cinco segundos;
  encerramento cancela a espera. Ações removidas pelo aplicativo são ignoradas
  antes de consultar um possível botão nativo já destruído.
- Não perturbe e configurações ficam no mesmo cartão. A seta do atalho Não
  perturbe abre essa área; a ação principal do atalho continua alternando o estado.
- Tab/Shift+Tab circulam dentro do cartão. Escape fecha o cartão e devolve foco
  ao acionador; interação pelo mouse retorna a foco neutro, sem realce preso.
- Histórico da sessão mantido em memória entre recargas do applet. Avisos
  transitórios são ignorados. A lista começa com vinte itens e oferece mostrar
  mais; atualizações preservam os atores de interface e o foco.
- A central fechada conta registros sem consultar os atores nativos. Sinais e
  temporizadores são liberados ao remover a última instância; o consumidor de
  notificações é registrado uma vez para todas as instâncias compartilhadas.
- Fontes, ícones, switch e cores acompanham o tema. Os novos textos existem em
  en/pt_BR/es e no fallback pt. Nenhuma preferência existente foi alterada.

## Validação

- npm run check: 60 arquivos JS aprovados; 71 testes Python executados,
  68 aprovados e três ignorados. Quinze cenários novos de notificações.
- Um banner percorreu apresentação, expiração e arquivamento reais. Histórico
  controlado com 25 notificações de teste usou objetos nativos; os demais itens
  foram inseridos pelo evento de arquivamento. Avisos do usuário foram preservados.
- Ações nativas confirmadas após liberar os menus; coexistência conferida com
  notifications@cinnamon.org. Dispensa e atualização mantiveram contagens corretas.
- Doze passos de Tab percorreram oito controles dentro do cartão; Escape e clique
  de fechamento mantiveram a central aberta e devolveram o foco corretamente.
- Três larguras (320, 400 e 600 nas opções do applet), lista longa, títulos/corpos
  extensos, aviso importante e estado vazio capturados. A captura vazia substitui
  somente o modelo de leitura; não limpa o histórico real. Todas ficaram na tela.
- Trinta reaberturas mantiveram um único modal e liberaram a pilha de menus ao
  fechar o cartão. Estado final: nenhum menu, grab, fixture ou operação pendente.
- A revisão visual corrigiu margens da linha de Não perturbe, limites da tela,
  isolamento do Tab, distinção entre lixeira e fechar e medição de textos com quebra.
- Dezoito arquivos instalados conferidos por hash; preferências byte a byte
  idênticas, dispositivos e painel preservados. Quarenta e quatro valores de
  tradução verificados nos catálogos instalados. Log final sem novos erros JS ou
  críticos. Inibição temporária de inatividade removida.

Evidências: verification/alpha108/check.log, notifications-unit.log,
native-notifications.json, final-state.json, translations.json e final-session.log.

[Cartão](../../verification/alpha108/normal.png) ·
[Largura menor](../../verification/alpha108/width-320.png) ·
[Texto extenso](../../verification/alpha108/long-text.png) ·
[Estado vazio](../../verification/alpha108/empty.png).

Backup: ~/.local/state/control-center/backups/20261027-163036-3440917d.

## Contrato e limites

A integração usa os objetos e eventos da versão instalada do Cinnamon:
[applet Notifications](https://github.com/linuxmint/cinnamon/blob/6.6.9/files/usr/share/cinnamon/applets/notifications%40cinnamon.org/applet.js)
e [MessageTray](https://github.com/linuxmint/cinnamon/blob/6.6.9/js/ui/messageTray.js).
Esses detalhes são internos ao shell e devem ser conferidos em futuras versões.
Sem a API necessária, o sino é ocultado e o acesso existente a Não perturbe é mantido.

Somente avisos disponibilizados pelo Cinnamon entram no histórico. Um aviso
novo entra após terminar seu banner, como no applet nativo; a política de Não
perturbe continua pertencendo ao sistema. O histórico não sobrevive ao reinício
do Cinnamon e não é gravado no disco. Imagens e links do corpo não são recriados;
a abertura padrão e os botões anunciados continuam disponíveis.

Não foram validados Orca nem Wayland. Nenhum pacote, serviço ou driver do sistema
foi instalado ou atualizado.
