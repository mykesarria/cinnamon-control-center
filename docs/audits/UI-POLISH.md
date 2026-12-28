# Polimento de interface — alpha.114

Atualização: a [alpha.115](OPENING-PERFORMANCE.md) foi instalada nesta sessão,
incluindo estas correções e os ajustes posteriores de desempenho e botões.

Data: 2026-11-05. Cinnamon 6.6.9/X11.
Pacote compilado em `dist/control-center@cinnamon-dev`; a instalação da sessão
permanece na alpha.113. A nova interface foi carregada em um escopo separado
para os testes nativos, sem substituir arquivos instalados.

## Correções

- Dicas nos botões de ícone do cabeçalho, navegação, player e notificações,
  nos controles Mudo/Desmutar e nas ações compactas de dispositivos. Reutilizado
  o tooltip existente que respeita o monitor; o texto acompanha o nome acessível.
  O Cinnamon descarta a dica automaticamente quando seu botão é destruído.
- Nas notificações, o foco retorna ao cabeçalho da lista antes de ocultar
  Mostrar mais/Abrir ou desabilitar ações/limpeza. A navegação continua no popup.
- Mudanças no título ou ícone de uma ação atualizam seu conteúdo e nome acessível
  sem recriar o botão focado. As permissões continuam vindo do serviço nativo.
- O contador do sino mede o texto pelo Pango, seguindo o padrão dos indicadores
  do painel. Dois dígitos e 99+ deixam de virar reticências. Mudanças de tema/fonte
  invalidam a medida; a conversão considera a escala da interface.
- Abrir fica à esquerda, com uma única redução de fonte. Fechar fica no topo
  dos títulos extensos. Os setters de Clutter alinham os botões; as propriedades
  homônimas de St.Bin alinham seus filhos e não produziam esse resultado.

Mudanças restritas a `src/ui/widgets.ts`, `src/ui/notifications.ts`, testes,
documentação e identificação da versão. Nenhuma opção, tradução, dependência ou
serviço adicional. Backend, comandos e políticas de dispositivos preservados.

## Verificação

- `npm run check`: TypeScript e build aprovados, 61 arquivos de testes JavaScript
  aprovados; 71 testes Python, 68 aprovados e três ignorados. Seis regressões novas
  reproduziram as falhas antes das correções e passaram depois delas.
- Matriz nativa: início, notificações, Wi-Fi, Bluetooth, energia e monitores em
  320/430 px, com fonte normal e 135%: 24 layouts inspecionados. A fonte foi
  medida em 13,33/18 px, evitando aceitar apenas uma alteração nominal de CSS.
- Histórico fictício com 21 avisos, contador 99+, foco após Mostrar mais, mudança
  de ação, ação indisponível, Tab/Escape e dica de configuração conferidos.
  Após o ajuste final de alinhamento, repetidos os quatro layouts das notificações
  e os três cenários adicionais. Títulos não invadem Fechar; Abrir mantém sua
  largura natural e a margem esquerda; contador não fica reticenciado.
- Preferências byte a byte idênticas; tema global, atores, ouvintes e quantidade
  de menus preservados. Popup temporário descartado e estado original da central
  restaurado. Nenhum novo erro JavaScript ou crítico no intervalo registrado.
- Verificadores de serviços da instância instalada, somente leitura:

| Área | Aprovados | Ignorados | Divergências |
| --- | ---: | ---: | ---: |
| Rede/Bluetooth | 19 | 1 | 0 |
| Áudio/mídia | 15 | 1 | 0 |
| Vídeo/energia | 20 | 2 | 0 |
| Serviços/ações | 15 | 2 | 0 |

Evidências em `verification/alpha114/`: `check.log`, `native-ui.json`,
`native-ui-pre-alignment.json`, capturas e os quatro relatórios `native-*.json`.
O roteiro usa popup, âncora, gerenciador e tema local próprios, sem avisos reais.
As tentativas iniciais inválidas foram preservadas: fechamento por entrada
externa, medidas antes da pintura e timeout com a troca do tema compartilhado.
Os dois ouvintes de orientação e os ouvintes da âncora afetados pelo primeiro
fixture foram restaurados; o fixture final confere a preservação desses sinais.

## Limites

Somente o tema atual e a escala física desta sessão foram renderizados. HiDPI
foi simulado nos testes de medidas; Wayland, Orca e painel vertical não foram
conferidos visualmente. Títulos extensos continuam sujeitos a quebra/reticências.
Bluetooth não tinha adaptador, Wi-Fi estava desativado e não havia player MPRIS.
Os verificadores também ignoraram brilho físico DDC, cache de brilho fechado e
execução de bloquear/sair. Não houve conexão, impressão, montagem, ejeção ou
mudança de energia para testar a interface. Estes resultados não certificam
hardware ausente nem instalação/recarregamento da alpha.114.

[Notificações em 320 px](../../verification/alpha114/normal-notifications-320.png)
· [Fonte ampliada](../../verification/alpha114/large-notifications-320.png)
· [Contador 99+](../../verification/alpha114/counter-99plus.png)
· [Dica de configuração](../../verification/alpha114/tooltip-configure.png)
