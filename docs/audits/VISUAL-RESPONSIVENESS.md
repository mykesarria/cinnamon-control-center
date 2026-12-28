# Auditoria visual, UX e interatividade

Data: 2026-10-25. Versão: **0.1.0-alpha.105**.

**Concluída no ambiente de desenvolvimento.** A revisão trata tanto o encaixe
do layout quanto a resposta visual à interação: aparência de botão, alvo
clicável, hover, pressão, foco, navegação, estados indisponíveis e feedback.
A alpha.105 está instalada com preferências e estados preservados.

## Correções confirmadas

| Problema observado | Resultado |
|---|---|
| Controles pareciam legendas até receber hover | Seletores, ícones de ação e botões de sessão têm superfície neutra discreta. Informações passivas continuam sem aparência de ação disponível. |
| Seletor podia recuperar uma área menor ao sair do modo compacto | Restauração de FILL no alvo interativo. Mouse real confirmou que ocupa a largura útil do rodapé e tem 32 px de altura; o texto permanece centralizado. |
| Hover/pressão podiam permanecer ao desabilitar | O helper libera o pressed/grab nativo sem emitir clicked e limpa hover, preservando checked. Reativar não restaura um hover antigo. |
| Pouca distinção entre estados de interação | Repouso, hover e pressão têm intensidades distintas; foco por teclado usa indicação interna, sem mudar dimensões. Transições de cor são curtas e usam o motor nativo do Cinnamon. |
| Retorno de navegação podia parecer destaque preso | Voltar pelo mouse limpa hover; Space/Escape devolve foco ao seletor original. Ambos os caminhos foram exercitados por eventos X11 reais. |
| Cartões de 320 px ocultavam estados e fragmentavam nomes | Badge/espaçamento menores, títulos com até duas linhas medidas pelo Pango e estado não vazio sempre visível. A largura ampla recupera uma linha. |
| Fonte ampliada podia desenhar conteúdo fora do cartão | A altura mínima inclui título, estado e padding, conferida também pela medida nativa do botão. Todos os cartões visíveis compartilham a maior altura, inclusive em refresh com a mesma página. Isso evita a média inadequada de linhas homogêneas do St.Table. |
| Nomes de dois DDC ficavam indistinguíveis | Reticências no meio preservam começo e sufixo; tooltip nativo limitado ao monitor mostra o nome completo. Não são criados identificadores de hardware. |
| Uma legenda continuava curta após aumentar a largura | Largura natural medida sem reticências, limitada ao espaço real. “External monitors” volta a aparecer completo quando cabe. |
| Sliders excediam a área com fonte a 135% | Mínimos explícitos de 45 px na horizontal e 42 px na vertical impedem que o mínimo herdado do tema force overflow. |
| Títulos de som/microfone/brilho comprimidos | Paginação considera a largura medida dos títulos. Som e microfone ficam juntos quando há espaço; brilho vai para outra página quando necessário. |
| Player inicialmente cortado em 720p | Quantidade de cartões por página considera a altura disponível quando há mídia. O transporte fica completo antes da rolagem dos níveis. |
| Scrollbar podia conservar largura de outro layout | Recalcular ao redimensionar, reabrir, navegar ou trocar tema; manter a posição ao atualizar. |

Arquivos de produção: `src/ui/widgets.ts`, `src/ui/control-center.ts` e
`package/stylesheet.css`, além dos identificadores de versão. As cores de
estado e a tipografia continuam ligadas ao tema do Cinnamon. Não foram
adicionadas dependências, serviços, controladores ou pacotes do sistema.
A disposição aprovada do player e a capa proporcional foram preservadas.

## Evidências finais

| Rodada | Casos aprovados |
|---|---:|
| 1080p, fonte normal, larguras 320/420/560/800, dois temas | 136/136 |
| 1080p, fonte 135%, larguras 320/420, dois temas | 32/32 |
| 720p, fonte normal, larguras 320/420, dois temas | 12/12 |
| 720p, fonte 135%, larguras 320/420, dois temas | 8/8 |
| **Total de layouts** | **188/188** |

Os 17 cenários incluem player completo, som/microfone isolados ou juntos,
DDC único/dois/quatro, subpágina de monitores, seletores de saída/entrada,
módulos ocultos/controles ausentes e listas extensas de Wi-Fi, Bluetooth,
bateria e impressoras. Temas Mint-Y e Mint-Y-Dark. As capturas não receberam
processamento de imagem; a galeria reúne 188 layouts e quatro estados de interação.

A aprovação automática exige menu na tela, ausência de recorte horizontal,
nenhum alvo visível coberto, filhos dentro do próprio cartão, paginação
estável na ida/volta e logs sem novos erros JavaScript, críticos ou falhas de
modal. Recorte vertical legítimo dentro de uma área rolável não é tratado
como extrapolação. As amostras visuais foram inspecionadas separadamente;
a primeira rodada geometricamente segura não foi confundida com aprovação UX.

O teste X11 realizou 13 sequências de abertura/fechamento/interrupção e um
ciclo adicional de navegação. Repouso, hover, pressão e foco foram capturados
com eventos reais. Confirmou retorno por mouse/teclado, largura/altura do
alvo, liberação dos grabs, restauração de foco/ponteiro e nenhuma ação de
serviço. Métodos de alteração ficaram bloqueados no teste: nenhum dispositivo
foi selecionado, nem níveis ou configurações alterados.

Esforço final: 100 ciclos/1500 visitas e 12 critérios aprovados, sem acúmulo
detectado de atores, labels, sinais, timers ou pilha de menus. Isso não é um
perfil completo de heap, CPU ou consumo de energia.

`npm run check`: TypeScript/build aprovados, 58 arquivos JS aprovados;
60 testes Python executados, 57 aprovados e três skips. Novos 21 cenários JS:
sete em tile-responsive, cinco em level-caption-responsive, cinco em
responsive-home e quatro em interaction-feedback. Sem testes Python novos
nesta rodada; o guard do roteiro também recebeu self-check independente.

## Restauração e histórico

17 arquivos/catálogos instalados conferidos; preferências byte a byte idênticas,
painel, monitores e estados preservados. A mudança temporária de resolução
teve watchdog/finally; janelas normais são restauradas e maximizadas ficam
sob responsabilidade do compositor. Tema original, modelos, métodos e política
de grab foram restaurados. A inibição temporária de idle foi removida ao final.

Backup final: `~/.local/state/control-center/backups/20261025-135457-9d1c2bad`.

Falhas intermediárias foram preservadas, incluindo os críticos da medição de
cartões fora do palco e os casos de altura incorreta. A medição agora usa a
fonte de um ator anexado e a altura uniforme é reaplicada em refresh. Uma
notificação externa cobriu o cabeçalho durante uma rodada baixa; os casos
foram reprovados e repetidos sem relaxar picking. Capturas da tela bloqueada
foram descartadas como evidência visual do applet. O roteiro recusa ScreenSaver
ativo, aceita o término normal desse serviço após desbloquear e usa inibição
apenas temporária, sem alterar preferências.

Evidências em `verification/alpha105/`: matrizes/PNGs final, final-large,
final-low e final-low-large; `native-modal.json`, `interaction/`, `native-stress.json`,
`check.log`, `final-install.json`, `final-state-output.json`, `final-session.log`
e `gallery.html`. O histórico da sessão não foi apagado; a janela final ficou
sem novos erros JavaScript, críticos ou falhas de modal.

## Limites

Sem validação de Orca, Wayland, HiDPI físico ou equipamentos adicionais.
Fonte a 135% foi exercitada por CSS local; não substitui uma sessão HiDPI real.
Modelos alternativos de hardware conferem apresentação/interação, não suporte
físico a cada equipamento. As capacidades continuam vindo dos serviços existentes.
Não foram executados impressão, montagem/ejeção, limites de carga, mudanças
de áudio/perfis, desligamento ou logout.
