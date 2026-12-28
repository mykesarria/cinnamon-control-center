# Notificações: interação, layout e custo de atualização — alpha.109

Data: 2026-10-27. Cinnamon 6.6.9/X11. Instalada, com preferências preservadas.

## Correções

- Substituir o ícone que dependia do tema por um sino simbólico distribuído com
  o applet, baseado no sino do Cinnamon. Preservar coloração do tema e usar
  contador simples, sem cápsula colorida; manter indicação de importância.
- Integrar o histórico à subpágina Notifications, com a mesma largura, cabeçalho,
  retorno e viewport dos demais módulos. Remover o segundo PopupMenu, sua lógica
  adicional de posicionamento, captura de teclas, foco e pilha de menus.
- Tornar o texto passivo: sem hover, foco de botão ou clique que execute a ação
  padrão. O Cinnamon removia avisos não residentes nessa ação; System Information
  podia simplesmente destruir sua fonte. Ler o corpo agora preserva o aviso.
- Mostrar Abrir somente se o daemon anunciou ação default ou se a fonte tem
  aplicação e método de abertura nativos. Revalidar essa capacidade ao clicar.
  Ações específicas e dispensa continuam delegadas ao Cinnamon.
- Colocar o horário abaixo da mensagem, separado do X. Reduzir o contraste dos
  cartões e reservar efeitos de interação aos botões. Manter título em até duas
  linhas, corpo em até quatro e ações anunciadas pelo aplicativo.
- Retirar o histórico do refresh geral de áudio/mídia/rede. Atualizar pelos
  eventos das próprias notificações, com revisão de dados e cache de largura.
  Não reordenar atores nem repetir medições Pango quando os dados não mudaram.
- Limpar pelo snapshot dos registros, sem consultar atores de texto. Verificar
  se ações antigas ainda pertencem ao aviso antes de ler botões possivelmente
  destruídos, e rejeitar registros destruídos antes de examinar o ator.
- Usar a navegação e o scroll da central. Tab/Shift+Tab permanecem na página;
  Escape/Voltar retornam ao acionador. O menu libera seu grab antes de abrir ações.

## Validação

- npm run check: 60 arquivos JS aprovados; 71 testes Python executados,
  68 aprovados e três ignorados. Vinte cenários de notificações atualizados,
  incluindo os novos casos de texto passivo, capacidades, descarte e cache.
- Um banner real foi arquivado; histórico controlado com 25 avisos de teste,
  coexistindo com o aviso existente do usuário. Os demais registros usaram
  objetos nativos e o evento de arquivamento. Histórico do usuário preservado.
- Clique real no corpo manteve o aviso e a página. Abrir e ação específica foram
  executados depois de fechar a central, com modalCount zero.
- Doze passos de Tab percorreram oito controles. Escape devolveu foco ao sino.
  Trinta aberturas alcançaram a página sem pilha de menus filha ou grab residual.
- Doze refreshes gerais reais não leram o histórico; o teste automatizado repetiu
  cem atualizações gerais com o mesmo resultado. Atualização do próprio aviso
  permaneceu funcional e preservou os atores e o foco.
- Capturas da página normal, lista longa, texto extenso, larguras 320/430/600 e
  modelo vazio. O estado vazio foi simulado na leitura, sem limpar avisos reais.
- Dezenove arquivos instalados conferidos por hash. Preferências byte a byte
  idênticas, dispositivos e painel preservados. Cinquenta e dois valores de
  tradução instalados verificados em en/pt_BR/pt/es. Inibição temporária liberada.

[Estado normal](../../verification/alpha109/normal.png) ·
[Largura menor](../../verification/alpha109/width-320.png) ·
[Texto extenso](../../verification/alpha109/long-text.png) ·
[Estado vazio](../../verification/alpha109/empty.png).

Backup: ~/.local/state/control-center/backups/20261027-180508-e7081efd.

## CPU e travamento: alcance da conclusão

A instrumentação teve heartbeat, contagem e limite de chamadas para impedir
que um laço de teste prendesse a sessão. Não encontrou laço infinito nem
reproduziu a travada intermitente relatada. A versão nova elimina o menu
sobreposto e o trabalho redundante comprovado sobre o histórico, mas isso não
confirma a origem de todas as ocorrências anteriores.

As amostras de três segundos de CPU do processo, em porcentagem de um núcleo,
não ocorreram em ambiente isolado. O próprio Cinnamon apresentou cerca de 23–32%
com a central fechada na rodada anterior e cerca de 30% na posterior. Houve
variação entre as janelas; os números não comprovam redução geral de CPU.
O resultado controlado é zero releituras do histórico por refreshes gerais.
São necessárias novas evidências se o travamento intermitente reaparecer.

## Log recebido e roteiros

O arquivo original permanece intacto. Os erros antigos de mount.get_name e
ator destruído em MessageTray estão descritos na auditoria anterior de mídias.
Eles não confirmam a causa da travada atual.

O primeiro roteiro desta rodada atribuiu app={} a uma fonte fictícia. Outro
applet do Cinnamon esperava app.get_id e registrou avisos. Houve também uma
chamada de teste ao sinal clicked sem seu argumento nativo. O roteiro foi
corrigido para fornecer a interface necessária e o argumento do clique; os
registros iniciais foram preservados em initial-fixture-session.log e
initial-native-notifications-run.log. Esses avisos não foram apagados do
.xsession-errors nem apresentados como falhas do código de produção.

A janela final, identificada por final-validation-log-start.json, não contém
novos erros JavaScript/críticos. Conferência em final-session.log. Estado final:
sem menus, grab, fixture, instrumentação ou temporizadores de teste pendentes.

Evidências em verification/alpha109/: check.log, native-notifications.json,
profile-before.json, profile-after.json, final-state.json e translations.json.
O sino deriva de notifications@cinnamon.org/icons/empty-notif-symbolic.svg,
com atribuição e licença GPL-2.0-or-later no próprio arquivo SVG.

Não foram testados Orca ou Wayland. Nenhum pacote, serviço ou driver do sistema
foi instalado ou atualizado.
