# Indicador de notificações no painel — alpha.112

Atualização alpha.113 (2026-10-30): porcentagem e contador agora ficam a 3 px
dos respectivos ícones, mantendo 6 px entre indicadores. Distâncias medidas
no Cinnamon e capturadas em verification/alpha113/panel-grouped.png.
A implementação final usa somente valores positivos e preserva o tema.

Data: 2026-10-30. Cinnamon 6.6.9/X11. Instalada.

Sino simbólico e contador aparecem quando há avisos no histórico nativo,
independentemente de o menu estar aberto. Ao remover o último aviso, ambos
saem do painel; se Não perturbe estiver ativo, permanece sua indicação sem
contador. Abrir o histórico não marca avisos como lidos nem os dispensa,
seguindo o comportamento do applet nativo.

O modo agrupado mantém a ordem dos atalhos. No compacto, sino/contador
substituem temporariamente o ícone da central, que retorna ao esvaziar o
histórico. A legenda vai até 99+; o tooltip mantém o total traduzido.
A opção Central de notificações controla esse indicador também, por instância,
sem depender da visibilidade do atalho Não perturbe.

Reutilizado o serviço existente, seu cache, sinais e agrupamento de atualizações.
Nenhuma consulta periódica, serviço, dependência, mensagem traduzível ou opção
adicional. Ícones, tamanho e texto acompanham o tema e o painel do Cinnamon.

## Validação

- `npm run check`: 61 arquivos JS aprovados e 71 testes Python executados,
  68 aprovados e três ignorados. Vinte e oito cenários de notificações,
  com quatro novos casos e dois ampliados nesta alteração.
- Conferência real de sino/contador nos modos agrupado e compacto, incluindo
  alinhamento vertical; desativação visual conferida com opções em memória.
- Página aberta e capturada em 430 px, com menu mapeado, opacidade e grab/modal
  válidos. Título/mensagem e rodapé inspecionados. A falha de abertura observada
  na alpha.111 não se repetiu; a causa original permanece sem diagnóstico.
- Dois avisos de teste removidos ao final, preservando o aviso real anterior.
  Preferências byte a byte idênticas; dispositivos e configuração do painel
  preservados. Sem fixtures, menu filho, grab ou modal restantes.
- Dezenove arquivos e 60 valores de tradução instalados conferidos. Log final
  sem novos erros JS/críticos. Backup:
  `~/.local/state/control-center/backups/20261030-202320-6a6fc541`.

![Indicador no painel agrupado](../../verification/alpha112/panel-grouped.png)

![Indicador no painel compacto](../../verification/alpha112/panel-compact.png)

[Página de notificações](../../verification/alpha112/notification-layout.png).

Evidências em `verification/alpha112/`: `check.log`, `native-panel.json`,
`final-install.json` e `final-state.json`. A primeira tentativa nativa falhou
antes de criar avisos porque o serviço ScreenSaver não estava ativo; o roteiro
foi corrigido para permitir a ativação da consulta GetActive, sem bloquear ou
desbloquear a sessão. Log inicial preservado em `native-panel-initial.log`.

Painéis verticais e tamanhos alternativos de ícone cobertos por simulação.
Não validados visualmente nesta rodada: painel vertical, HiDPI, outros temas,
fonte ampliada e layout de notificações em 320 px. Orca/Wayland não testados.
