# Auditoria preventiva — bloco 5: validação integrada

Data: 2026-10-25. Versão resultante: 0.1.0-alpha.104.

**Estado: concluído no ambiente de desenvolvimento.** As correções estão
instaladas e as novas execuções passaram: 32 cenários visuais, 100 ciclos de
esforço com 1500 visitas, 13 sequências de entrada X11 e dez checks ATK.
A janela final e cada roteiro corrigido ficaram sem novos erros JavaScript,
críticos ou falhas de `pushModal`. O histórico de erros permanece preservado.

## Escopo

Integração dos quatro blocos anteriores, com prioridade para interface,
usabilidade e acessibilidade: abertura e fechamento, navegação por teclado,
foco, textos extensos, paginação, controles de mídia/áudio/brilho, telas com
pouca altura, capacidades ausentes, persistência, múltiplas instâncias e
liberação de sinais/temporizadores. Os contratos de rede, mídia, energia e
serviços continuam cobertos pelas auditorias específicas já registradas.

A central permanece uma orquestradora das capacidades existentes. Este bloco
não adiciona serviços, controladores, permissões, dependências nem opções de
hardware. Não instala ou atualiza pacotes do sistema.

## Problemas corrigidos em produção

| Frente | Correção e resultado esperado |
|---|---|
| Altura disponível | O conteúdo das páginas passa por um `St.ScrollView` limitado à altura disponível. Cabeçalho, aviso e ações finais ficam fora desse viewport. Em telas baixas, os controles passam a ser alcançáveis por rolagem vertical em vez de ultrapassar a tela. |
| Largura e rolagem | A largura real da barra do tema, convertida pela escala da interface, é reservada no layout. A barra não fica sobre as setas de paginação. Não há rolagem horizontal no corpo; a grade e os cartões se ajustam ao espaço restante. |
| Cartão de brilho | Quando o corpo já está rolando, o cartão conserva sua largura e altura natural, evitando uma segunda barra de rolagem desnecessária e o estreitamento dos controles de brilho. |
| Navegação e foco | Trocar de página ou reabrir a central reinicia a rolagem; atualizar preserva a posição de leitura. O foco revela primeiro a linha na lista interna e depois seu viewport no corpo, sem somar duas vezes o deslocamento da linha. |
| Elementos que desaparecem | Ocultar o resumo de impressoras, perder a entrada/saída de áudio, dispensar um erro ou transformar uma ação em informação transfere o foco para um alvo visível. Entradas em andamento são canceladas antes de esconder o respectivo controle. |
| Textos de listas | Detalhes com quebra reservam a altura medida pelo Pango, inclusive para palavras longas e escalas diferentes. Detalhes vazios não ocupam uma segunda linha. Linhas com ação e estado reservam espaço separado para ambos. |
| Acessibilidade | Detalhes de blocos, seletores e ações ficam disponíveis como descrição ATK. A chamada usa explicitamente `Atk.Object`, pois botões nativos também expõem métodos homônimos de `Atk.Action`. Descrições iguais não geram notificações repetidas. |
| Estados acessíveis | Mute e pontos de paginação têm semântica de botão alternável e estado selecionado. Volume zero não inventa uma flag de mute. Um objeto acessível retido não altera um slider que já saiu da tela. |
| Troca de orientação | Alternar um controle entre horizontal e vertical encerra o arraste anterior e libera o dispositivo antes de trocar o eixo. |
| Player compacto | A timeline conserva um mínimo explícito de 48 px ao receber a cor do tema. Isso evita que o mínimo de 15 em herdado do tema expulse o relógio total nas larguras compactas. O enquadramento proporcional da capa e a disposição aprovada do player são preservados. |
| Tooltip do painel | O tooltip continua sendo o componente nativo do Cinnamon. Depois do posicionamento nativo, seus limites são restringidos ao monitor, considerando as margens do tema. A adaptação é removida no descarte da instância. |
| Capacidades e ciclo de vida | O indicador de brilho externo exige faixa confirmada pelo monitor. Abrir a central não consulta o módulo DDC oculto pela preferência. Callbacks tardios de configuração, redefinição de tamanho e inclusão no painel não atuam depois do descarte do applet. |

Arquivos de produção envolvidos: `src/applet.ts`, `src/ui/widgets.ts` e
`src/ui/control-center.ts`, além dos identificadores de versão da alpha.104.
As mudanças não alteram os serviços de hardware das fases anteriores.

## Testes automatizados

`verification/alpha104/check.log` registra TypeScript e build aprovados,
54 arquivos de teste JavaScript aprovados e 60 testes Python executados: 57
aprovados e três ignorados. São 30 novos cenários JS neste bloco:

| Arquivo | Cenários | Cobertura |
|---|---:|---|
| `widgets-integrated.test.cjs` | 11 | Medição/quebra de detalhes, espaços de ação/estado, descrições ATK, conflito Object/Action, notificações redundantes, mute, mudança de eixo, foco e objetos acessíveis antigos; inclui confirmação do refresh fora da tela. |
| `lifecycle-integrated.test.cjs` | 8 | Callbacks após descarte, módulo DDC oculto, capacidade confirmada, conclusão de comandos/D-Bus, navegação repetida e remoção de uma instância sem afetar a outra. |
| `integrated-ui-audit.test.cjs` | 5 | Foco após esconder elementos, largura real da scrollbar em escalas 1/2 e seleção anunciada nos dois paginadores. |
| `integrated-scroll-layout.test.cjs` | 5 | Corpo limitado, ações externas ao viewport, foco em rolagens aninhadas, posição de leitura e cooperação com o cartão de brilho. |
| `panel-tooltip-bounds.test.cjs` | 1 | Tooltip nativo limitado em monitor com origem negativa, recuperação da largura natural e restauração do método original. |

Esses cenários também verificam comportamentos que já funcionavam; a contagem
não representa 30 defeitos de produção diferentes. Não foram acrescentados
novos testes Python neste bloco.

## Evidências nativas antes e depois

Evidências em `verification/alpha104/`:

- As capturas da alpha.103 em `baseline/` e `baseline-low/` mostram o texto de
  energia cortado e, em 720p, conteúdo/ações fora da tela. A matriz da alpha.104
  encontrou 28/28 casos geometricamente seguros em 1080p e 4/4 em 720p. A
  inspeção visual está em `visual-review.md`. As repetições finais com o roteiro
  corrigido confirmaram 28/28 e 4/4, com logs limpos e restauração completa.
- A matriz cobre Mint-Y e Mint-Y-Dark, larguras de 430 e 320 px, player completo,
  somente som, um/dois monitores DDC, ausência de controles, bateria com texto
  extenso e lista longa de impressoras. A checagem inclui limites da tela,
  recorte horizontal dos viewports e picking dos alvos reativos inteiramente
  visíveis. Parte de uma linha legitimamente cortada por rolagem vertical não
  é tratada como botão coberto.
- A baixa resolução usa temporariamente o modo real 1280×720, com watchdog de
  restauração e `finally`. Os testes comparam a restauração do modo e tratam
  separadamente janelas normais, maximizadas e de tela inteira.
- `accessibility-before.json`: oito falhas e duas aprovações na alpha.103.
  `accessibility-after.json`: dez verificações ATK aprovadas na alpha.104,
  modelos restaurados. Isso valida os estados/descrições expostos ao ATK;
  não substitui uma sessão com Orca.
- `tooltip-before.json` registra um tooltip de 4250 px numa tela de 1920 px.
  `tooltip-after.json` confirma o limite do monitor e a classe nativa,
  respeitada a tolerância de arredondamento de coordenadas do compositor.
- `final-install.json`, `before-install-session.json` e
  `after-install-session.json` registram a instalação/reload da alpha.104 e a
  conferência de 17 arquivos/catálogos e das preferências. `final-check-output.json`
  confirma novamente hashes, preferências idênticas, painel, monitores e estados
  preservados; métodos reais restaurados, nenhuma fixture ou operação pendente.
- `gallery.html` reúne as 32 capturas finais para inspeção, sem processamento
  das imagens. Os temas foram aplicados temporariamente ao stage da sessão e
  o mesmo objeto de tema original foi restaurado, sem gravar preferências.

A primeira execução de esforço nativo não demonstrou uma fuga de atores: o
conjunto real de redes Wi-Fi mudou durante a medição, alterando o número de
linhas. O roteiro foi reforçado para congelar os modelos exibidos e comparar
as mesmas coleções antes/depois, mantendo os critérios estritos de atores,
labels, scopes, timers e pilha de menus. A execução corrigida de 100 ciclos,
com 1500 visitas a páginas em aproximadamente 86 segundos, passou em todos os
12 critérios: modelos estáveis, scopes, timers, atores, labels, uiGroup, pilha
de menus, fechamento, ausência de ações, animações/interrupção e restauração.
Os logs também permaneceram limpos; detalhes em `native-stress.json`.

## Erros de sessão e correção dos roteiros

O log enviado pelo usuário continha erros reais dos testes e avisos anteriores
ao carregamento do applet. O arquivo da sessão não foi apagado ou limpo para
ocultar esses registros.

1. O roteiro visual antigo atribuía `null` à propriedade `theme` do menu para
   restaurar herança. A implementação C de `St.Widget` dessa versão não aceita
   essa operação e emitia `g_object_ref: G_IS_OBJECT failed`. A produção não
   usa esse setter. O roteiro agora guarda o tema não nulo do `St.ThemeContext`
   do stage, aplica os temas temporariamente e restaura o objeto original,
   sem gravar preferências do Cinnamon.
2. A primeira alternativa de host temático reparentava o menu. O BoxPointer
   nativo pressupõe que seu ator continue em `Main.uiGroup`, produzindo um
   novo crítico de parentesco do Clutter. Essa alternativa foi retirada. A
   execução malsucedida foi preservada em `harness-host-failure-output.json`
   e `harness-host-failure-session-errors.log`.
3. O cleanup antigo restaurava os modelos, mas deixava os métodos temporários
   sem restaurar. O roteiro passa a restaurar métodos e descritores no
   `finally`, mesmo se a restauração de uma parte da interface falhar. Um token
   impede que uma execução desfaça o fixture de outra. O applet foi recarregado
   para recuperar os métodos reais antes da nova rodada.
4. Abrir menus repetidamente por `Eval` também tentou adquirir grabs fora de
   um evento real, situação em que o timestamp do Cinnamon pode ser zero ou
   antigo. As matrizes programáticas desativam temporariamente a aquisição de
   grab pelo menu e restauram a política original. A abertura por entrada X11
   real passou separadamente: oito ciclos completos com Tab/Escape e cinco
   reaberturas durante o fechamento, com grabs liberados, foco e ponteiro
   restaurados. `native-modal.json` registra todos os critérios aprovados e
   nenhum novo aviso de modal. Não foi necessária mudança de produção nesse fluxo.
5. Cada nova execução captura inode e offset inicial de `.xsession-errors`,
   preserva as novas linhas e falha se houver erro JavaScript, crítico ou
   `pushModal: invocation of begin_modal failed`. `clean-log-start.json` documenta
   o offset 21534 e o inode da janela final, depois da correção do host, sem
   apagar os erros históricos. Os guards individuais cobrem cada execução
   integral; `final-session.log` e `final-check-output.json` confirmam a janela limpa.

As mensagens “Unknown network device type” e “Removing a network device that
was not added” vêm de `/usr/share/cinnamon/applets/network@cinnamon.org/applet.js`,
linhas 2119/2124. Não são emitidas pela central. Avisos de smartcard, AT-SPI,
IBus e Polkit já estavam registrados antes do carregamento do applet. Este bloco não altera autostart,
serviços de autenticação ou componentes do sistema para silenciá-los.

## Contratos nativos e preservação

| Verificador somente leitura | Aprovados | Ignorados |
|---|---:|---:|
| Rede/Bluetooth | 19 | 1 |
| Mídia/áudio | 15 | 1 |
| Vídeo/energia | 21 | 2 |
| Serviços/CUPS/removíveis | 15 | 2 |
| Sessão | 10 | 1 |

Total: 80 checks aprovados, sete ignorados, nenhuma falha. Os skips são:
Blueman sem serviço ativo; nenhum player MPRIS ativo na leitura; brilho com
menu fechado/cache não atualizado; brilho DDC físico não consultado; duas
políticas que não negam Lock/Logout (endpoints conferidos separadamente); e
contrato Lock sem owner ativo. Não são convertidos em aprovações de hardware.
CUPS foi atualizado por consulta normal, sem imprimir nem abrir outro programa.

A instalação alpha.104 criou backup em
`~/.local/state/control-center/backups/20261024-235644-3666fd5c`.
A recarga posterior necessária para remover os bloqueios do roteiro antigo
está registrada em `harness-recovery-reload.json`. O estado atual foi comparado
à amostra do início desta rodada (`before-verification-session.json`), sem
confundir mudanças legítimas do uso diário com efeitos dos testes.
Nenhum pacote, serviço ou driver foi instalado/atualizado.

## Limites

Não foram exercitados Orca, HiDPI físico, Wayland nem
hardware adicional. Configurações alternativas de desktop/notebook,
periféricos ausentes e múltiplos monitores são modelos de interface; não
confirmam compatibilidade física com cada equipamento.

As ações de hardware e sessão ficam bloqueadas nos fixtures visuais. A troca
temporária de resolução é a exceção explícita, autorizada para esta máquina
de desenvolvimento e protegida por restauração. Não se executam desligamento,
logout, impressão, montagem/ejeção ou instalação de dependências para validar
a interface. Os serviços existentes continuam responsáveis por capacidades,
permissões, confirmações e resultado final das ações.

## Referências conferidas

- Fontes instaladas: `/usr/share/cinnamon/js/ui/main.js`,
  `/usr/share/cinnamon/js/ui/popupMenu.js` e GIR do Cinnamon; contratos
  `St.ThemeContext`, `St.ScrollView` e `Atk.Object`/`Atk.Action`.
- [St.Widget — Cinnamon 6.6.9](https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/src/st/st-widget.c):
  implementação do setter de tema.
- [St.ScrollView — Cinnamon 6.6.9](https://raw.githubusercontent.com/linuxmint/cinnamon/6.6.9/src/st/st-scroll-view.c):
  pintura/picking e propriedade `vscrollbar-visible`. O roteiro usa a
  visibilidade efetiva da barra, em vez de assumir que ator mapeado significa
  barra pintada.
