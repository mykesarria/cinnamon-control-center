## Serviços simulados

`tests/simulation/run.sh` roda os serviços do applet com as bibliotecas
verdadeiras contra NetworkManager, BlueZ, UPower, ddcutil e PipeWire simulados,
num barramento separado; não toca na rede, no som nem na tela reais. Sem
argumentos roda todos os cenários em paralelo (cerca de 30 s); com um nome, mostra
cada passo: `run.sh suspend` cobre a volta da suspensão.

## Alpha.115 — abertura e botões

Executar `npm run check`. popup-close verifica uma atualização em cache antes
da abertura nativa, leituras somente após paint e cancelamento ao fechar antes
ou depois desse evento. tile-responsive verifica reutilização das medidas,
invalidação por texto/fonte/escala/stage e redução da altura compartilhada.
printers verifica reabertura com cache recente, expiração e acesso à lista.

`verification/alpha115/profile-open.py` mede cinco aberturas com métodos
temporariamente instrumentados e heartbeat de 16 ms. Aceita um JS compilado e
CSS para comparação em um popup isolado, sem instalação. As chamadas de
serviços são as leituras normais de abertura; nenhum botão de sistema é acionado.
Comparar os mesmos modos; não misturar os números da instância instalada com
os do popup de teste. O primeiro ciclo inclui aquecimento e deve ficar separado.
O roteiro restaura métodos, assinaturas e o estado original do menu.

native-ui.py valida fundos circulares, transparência do botão externo e altura,
fonte e largura das ações; captura hover/foco sem executar ações de sessão.
Seu tema local exclui o CSS instalado para evitar misturar versões.
native-focus-theme.py confere o ThemeContext real, sem clonagem de folhas CSS:
alpha externo zero, círculo/hover/foco e Tab/Escape a partir do foco neutro.
Não carregar entradas vazias retornadas por get_custom_stylesheets após reload.

## Alpha.114 — dicas e foco dos botões

Executar `npm run check`. As novas regressões em notifications.test.cjs verificam
o fim da paginação do histórico, ações indisponíveis, remoção de Abrir, limpeza
pendente e mudanças de texto/ícone que mantêm a identidade do botão. O caso em
interaction-feedback.test.cjs confere dicas dinâmicas, limites e descarte.
O contador do cabeçalho cobre crescimento/redução e novas métricas de fonte/HiDPI.
O mock de Tooltip agora acompanha o descarte automático do ator, como no Cinnamon.

`verification/alpha114/native-ui.py` carrega o JavaScript compilado em um
escopo separado e cria um popup temporário com âncora e gerenciador próprios.
Não instala a versão nem substitui o applet carregado. Usa avisos fictícios e
serviços reais somente para leitura; não clicar nas ações de sistema. O roteiro
restaura foco/ponteiro, descarta atores/sinais e confere preferências byte a byte.
As capturas aguardam pintura real antes das medidas; inspecioná-las visualmente.

## Alpha.112 — indicador no painel

Executar `npm run check`. Os casos adicionais de notifications.test.cjs verificam
contagem sem ler atores de texto, menu fechado, avisos transitórios, remoção do
último aviso, 99+, agrupado/compacto, Não perturbe, configuração por instância,
orientação, tamanho do ícone, alinhamento com a bateria e descarte do contador.

`verification/alpha112/native-panel.py` cria e remove apenas seus próprios
avisos, preserva os existentes e testa opções numa cópia temporária em memória.
Não escreve preferências, não altera dispositivos e não limpa o histórico real.
Confere visibilidade/alinhamento do indicador, dois modos de painel, desativação
visual e abertura da página de notificações. Inspecionar as três imagens antes
de aceitar o resultado; comparar preferências, arquivos instalados e o log final.

## Alpha.111 — configuração e texto das notificações

Executar `npm run check`. Os quatro cenários novos em notifications.test.cjs
verificam padrão ativado, inicialização com preferência desativada, liga/desliga
por instância e cancelamento de ações adiadas sem destruir avisos nativos.
Desativar a central deve preservar o Não perturbe e os outros applets.

O roteiro `verification/alpha111/native-layout-settings.py` simula a
alteração externa da configuração pelo arquivo e `remoteUpdate`, preservando
seu valor original no finally. Antes e depois de fotografar, exige menu aberto,
mapeado, com opacidade, grab e modal ativos. Cada nova execução usa outra pasta.
A inspeção visual da imagem continua obrigatória. Não aceitar coordenadas
corretas ou apenas `passed: true` como evidência de renderização; as primeiras
capturas desta versão foram invalidadas por mostrarem somente o fundo.

Confirmar a sessão desbloqueada pela API antes de atribuir falhas de captura ao
bloqueio. Repetir 320/430 px e fonte ampliada quando a inspeção da sessão estiver
disponível; confirmar que o tamanho da fonte realmente mudou. Nenhuma imagem
da primeira execução comprova o resultado visual ou a escala ampliada.

## Alpha.109 — página e ações de notificações

Executar `npm run check`. Em `tests/system/notifications.test.cjs`, verificar texto
passivo sem perda de avisos, capacidades reais para Abrir, data separada do X,
cache após cem refreshes gerais, ações antigas/destruídas, histórico vazio e
múltiplas instâncias sem menu adicional. O roteiro nativo atualizado está em
`verification/alpha109/native-notifications.py`; os roteiros alpha.108
são históricos e ainda esperam o menu filho removido. Não usar o modelo vazio
para limpar avisos reais. Fontes fictícias vistas por outros applets devem
fornecer app.get_id; o sinal St.Button.clicked exige seu argumento nativo.

## Alpha.108 — central de notificações

Executar `npm run check`. Os casos de `tests/system/notifications.test.cjs` cobrem
histórico nativo/transitório, identidades repetidas, atualização e ordem,
ações padrão/específicas, controles indisponíveis, limpeza durante chegada de
outros avisos, transições de banner, timeout, descarte, cache da sessão,
instâncias compartilhadas, foco, lista longa, estado vazio e limites da tela.
A central fechada não deve consultar os atores dos avisos retidos.

`verification/alpha108/native-notifications.py` usa notificações reais
com conteúdo de teste e histórico controlado. Confere também um banner real
até o arquivamento. Clica no sino e nos botões, percorre Tab/Escape, exercita
três larguras e trinta reaberturas, fotografa texto longo e estado vazio.
A captura vazia substitui apenas o modelo de leitura, sem apagar avisos reais.
Nunca usar o botão de limpar globalmente quando houver histórico do usuário.

## Alpha.107 — mídias, notificações e tooltips

Regressões em drives-audit, orchestrator-safety, level-caption-responsive e
removable_devices_test. Roteiros específicos do desktop em
verification/alpha107/. native-removable.py substitui apenas o monitor
em uma subclasse de teste e usa Gtk.MountOperation no processo externo sobre
volumes fictícios; nunca executa operações de disco reais. native-notification.py
confere o rótulo do banner e sua reapresentação após expirar. Os catálogos
instalados são verificados em translations.json/final-state.py.

Executar serialmente e ler os roteiros antes. A destruição das notificações
fictícias aguarda a animação nativa; não destruir atores durante SHOWING.
Preservar logs intermediários e conferir uma janela final sem erros.
Os roteiros não autorizam formatar, montar ou ejetar um dispositivo real.

## Alpha.105 — auditoria visual e responsiva

Regressões em tile-responsive, level-caption-responsive e responsive-home.
A matriz nativa específica da máquina está em
`verification/alpha105/responsive-matrix.py`, com larguras e cenários
selecionáveis, `--large-text` para CSS local a 135%, e `--pagination-check`
para visitar ida/volta todas as páginas de cartões e comparar contagem/seleção.

O runner recusa iniciar com ScreenSaver ativo; não desbloqueia a sessão. Durante
capturas solicita inibição temporária de inatividade ao SessionManager e libera
no finally, sem gravar preferências. Todos os demais cuidados/restaurações da
matriz alpha.104 permanecem. `--low-resolution` continua exclusivo da topologia
explicitamente documentada, com watchdog; usar conjuntos pequenos nessa opção.

## Alpha.104 — validação integrada de interface

`npm run check` cobre os 30 novos cenários de widgets, foco, rolagem, tooltip e
ciclo de vida. A matriz nativa e os resultados estão em
`verification/alpha104/`; relatório completo em
[audits/INTEGRATED-VALIDATION.md](audits/INTEGRATED-VALIDATION.md).

Os roteiros dessa pasta são evidências específicas desta máquina de
desenvolvimento, não ferramentas portáveis para executar sem leitura prévia.
Executá-los serialmente, com menu fechado e desktop ocioso, sem outro fixture.
A matriz usa modelos fictícios e bloqueia ações/consultas; o stress fixa os
modelos exibidos e mantém critérios estritos de recursos. Todos restauram os
métodos originais. A aquisição de grab não é testada por Eval: `native-modal.py`
usa eventos X11 reais e exige libX11/libXtst já presentes, sem instalar pacotes.

`visual-matrix.py --label NOME` muda temporariamente o tema em memória do stage
sem alterar preferências; o `finally` restaura o mesmo objeto não nulo. Nunca
atribuir null ao theme de St.Widget ou reparentar o ator do BoxPointer.
`--low-resolution` é exclusivo da topologia documentada: altera eDP-1 de
1920×1080 para 1280×720 com watchdog e restauração das janelas. Não generalizar
esse comando a outro equipamento. Cada execução exige logs novos sem erros JS,
críticos ou falhas de modal e registra/restaura seu estado.

Não confundir aprovação de modelos fictícios/ATK com validação de hardware
físico ou Orca. Não executar ações de energia, impressoras ou removíveis para
testar apenas a interface.

## Alpha.103 — auditoria repetível de serviços e ações

`npm run check` inclui regressões de CUPS, removíveis, desktop, sessão, políticas
e UI. Não exige executar ações no hardware ou na sessão.

Com o applet carregado, executar `python3 tests/native/system_services.py`.
É somente leitura: compara GSettings/Color, VolumeMonitor e CUPS independente
do helper. Não monta/ejecta, não imprime/cancela, não altera configurações nem
executa Lock/Logout/Shutdown. Estado em mudança, consulta pendente ou cache de
impressoras ainda não pronto ficam explicitamente ignorados. A saída não contém
nomes/IDs de dispositivos, trabalhos ou usuários. Abrir a página de impressoras
atualiza o cache pelo fluxo normal, sem imprimir.

Cobertura, fontes, evidências e limites em
[audits/SYSTEM-SERVICES-ACTIONS.md](audits/SYSTEM-SERVICES-ACTIONS.md).

## Alpha.102 — auditoria repetível de vídeo, brilho e energia

`npm run check` inclui regressões de tela, teclado, bateria, DDC, perfis e UI.
Na sessão Cinnamon com o applet carregado, executar
`python3 tests/native/video_power.py`. Compara as APIs reais ao modelo por leitura,
sem alterar brilho, perfil, limites, layout ou preferências e sem executar ddcutil.
Abra a central e aguarde a sincronização para conferir o percentual de brilho;
com menu fechado esse cache é explicitamente ignorado. Mudanças durante a amostra
e recursos ausentes produzem skip, sem expor nomes/seriais/caminhos na saída.

Os casos de remoção, owner novo e substituição no mesmo bus são simulados nos
testes; não é necessário reiniciar serviços nem mudar o hardware para executá-los.
Cobertura, evidências e limites em [audits/VIDEO-BRIGHTNESS-POWER.md](audits/VIDEO-BRIGHTNESS-POWER.md).

## Alpha.101 — indicador de privacidade do microfone

No painel agrupado, um microfone disponível continua visível quando mutado,
com ícone riscado e tooltip “Mutado”. Ao desmutar, conferir os níveis baixo,
médio e alto. Volume 0% continua distinto da flag mute: texto mostra 0%,
sem gravação automática de mute. A preferência de ocultar o microfone e a
ausência de entrada continuam respeitadas; no modo compacto, conferir o tooltip.

## Alpha.100 — auditoria repetível de mídia e áudio

`npm run check` inclui regressões de mídia, áudio e interação, além dos testes
offline do verificador. Na sessão com o applet carregado, executar
`python3 tests/native/media_audio.py`. É somente leitura: compara Cvc/PulseAudio
via pactl JSON já instalado e MPRIS via D-Bus, sem Play, Seek, volume, mute ou
seleção de dispositivo. Ausência de recurso e mudanças durante a amostra são
identificadas como skip; a saída não inclui nomes de mídia/dispositivos ou URLs.

Cobertura executada, capturas e limites em [audits/MEDIA-AUDIO.md](audits/MEDIA-AUDIO.md).

## Alpha.99 — auditoria repetível de conectividade

`npm run check` inclui as regressões de rede, Bluetooth, modo avião e os testes
offline do verificador nativo. Não altera a rede nem exige novo hardware.

Na sessão Cinnamon com o applet carregado, executar
`python3 tests/native/connectivity.py`. É somente leitura: não abre o menu, não
solicita scan, não conecta/desconecta e não escreve preferências. Divergências
retornam código 1; serviço ausente ou estado alterado durante a amostra fica
explicitamente identificado. A saída não contém identificadores pessoais.

Cobertura executada, casos simulados e limites físicos estão em
[audits/NETWORK-CONNECTIVITY.md](audits/NETWORK-CONNECTIVITY.md).

## Alpha.84 — horizontal isolado e paginação responsiva

Com somente som, somente microfone, brilho nativo ou um DDC, conferir ícone
estático no título, dispositivo acima à direita e porcentagem no final da barra.
A linha inferior desaparece. Na subpágina de um DDC, a altura deve recolher junto.
Repetir mudanças entre um e vários controles, preservando o seletor e o foco.

Com largura de 320px, som + microfone + dois DDC devem formar duas páginas:
áudio em uma e dois DDC na outra, sem pilha de barras horizontais. Quatro DDC
adicionam outra página de dois. Usar bolinhas e setas com mouse/teclado, sem
contagem textual visível. Em largura menor, todos os controles devem continuar
alcançáveis. Nenhum monitor nativo divide grupo com um externo.

Simular entrada em 0% com mute=false e depois mute=true: a interface deve
distinguir Volume: 0% de Mutado, mantendo a cor do botão ligada à flag real.
Níveis alteram o ícone de sensibilidade, sem escritas automáticas de mute.

## Alpha.83 — cartões e subpágina de brilho externo

Conferir bordas dos cartões com player, grade e impressoras. Com som e microfone,
ambos ficam no mesmo cartão. Ocultar capacidades só na interface para conferir
as combinações, sem alterar dispositivos: um controle fica compacto e nenhum
controle remove a área. A central não deve ter rolagem horizontal.

Com brilho nativo e DDC, abrir **Monitores externos**: título e Voltar no alto,
som/microfone ocultos, controles DDC identificados e até dois por página. Quatro
externos formam duas páginas. Voltar/Escape restaura a principal; por mouse,
nenhum destaque permanece preso; por teclado, foco visível no seletor de origem.
Sem brilho nativo, DDC aparece diretamente. Remover um grupo recolhe controles
indisponíveis, sem tentar gravação. Testar altura limitada e largura compacta;
eventual rolagem fica somente dentro do cartão de brilho.

O Power.Screen instalado só oferece um percentual compartilhado. Não simular
controle independente para cada tela física. Paginação de vários monitores deve
ser distinguida entre simulação e hardware real em VALIDATION.md.

## Alpha.70 — disponibilidade sem testar gravação

Com ChargeThresholdSupported=true, mas sem ChargeThresholdSettingsSupported,
abrir Energia deve mostrar a bateria sem botão de alteração e sem aviso de erro.
Reabrir e recarregar o applet deve preservar essa ausência. Informações de carga,
porcentagem e limites já ativos continuam visíveis. Não clicar em controles de
carga para testar compatibilidade nem instalar dependências.

Regressões simuladas cobrem máscaras ausentes, vazias, inválidas, bits desconhecidos,
operações reconhecidas, chegada/invalidação de capacidade e tentativa direta
bloqueada pelo serviço. Limites anunciados continuam explícitos e confirmados por
leitura D-Bus; falhas do backend retiram a ação, negação e timeout permitem retry.
A validação real nesta revisão é somente de leitura/visibilidade com o serviço atual.

## Alpha.63 — validação dos contratos

Regressões automatizadas cobrem recarga durante proteção de Autoconnect, nova
instância sem os objetos NM anteriores, dono trocado, registro inválido, falha de
gravação, negação, rede já ligada e recuperação sem Enable/ActivateConnection.
Também cobrem VPN privada/WireGuard, permissões de GSettings, atalhos por xlet,
endpoint de energia incompleto/negado, respostas antigas, CUPS Python sem CLI e
APIs internas opcionais ausentes.

Validação física de modo offline, troca de conexões e políticas administrativas
deve ser feita em sessão local apropriada. O registro recupera a proteção de
Autoconnect; não reproduz perfis ou VPNs após reiniciar o applet. Sem desligar a
rede, validar apenas leitura de capacidade, estado, abertura e posicionamento.
O resultado executado fica em VALIDATION.md; este roteiro não declara execução.

## Alpha.14 — pontos prioritarios para teste visual real

1. Abrir a central com poucos itens, expandir a lista de saidas de audio,
   expandir ambos os monitores DDC: a grade nao deve se deslocar horizontalmente
   e a barra de rolagem deve ser discreta. Testar Mint-Y claro/escuro e Cinnamon.
2. Sem selecionar nenhuma saida manualmente, confirmar que a atual aparece
   junto do titulo **Volume** na primeira abertura. Alternar entre HDMI,
   alto-falantes e fone; a linha inteira deve selecionar o dispositivo.
   A saida ativa fica marcada e sem um botao "Select" desnecessario.
3. Em Rede, clicar em uma rede Wi-Fi desligada/nao conectada para iniciar a
   conexao. O estado ativo e o pedido de senha devem continuar corretos.
   Nunca desconectar Ethernet ativa durante acesso remoto: permanece um botao
   explicito "Disconnect".
4. Brilho externo aparece logo apos Volume, antes de Impressoras. Para dois
   T23i-30 devem constar "T23i-30 · 1" e "T23i-30 · 2"; ajuste cada um apenas
   se for seguro e sem outro programa DDC/CI competindo pelo I2C.
5. Checar alinhamento da porcentagem (0%, 19%, 100%) e margens simetricas
   em tema claro/escuro; listas longas devem rolar sem overflow.

**Os itens acima sao um roteiro pendente, nao testes reais ja efetuados.**

---

## Alpha.12 — testes necessários quando o Cinnamon estiver disponível

1. **Sem acionar botões:** verificar montagem inicial sem mudanças de energia,
   sem polling de DDC/CI e com VPN oculta quando não configurada.
2. **Modo avião (somente acesso local):** iniciar com Bluetooth ligado e Wi-Fi
   conectado; ao ativar, confirmar Wi-Fi e Bluetooth desligados e o cabo ainda conectado; desativar
   e confirmar restauração. Repetir com Bluetooth previamente desligado (deve
   continuar desligado). Não fazer esse teste por acesso remoto. O estado de
   restauração **não sobrevive a reiniciar o applet/sessão**; evite recarregar
   enquanto o modo avião estiver ativo.
3. **Rede:** confirmar distinção entre sinal fraco/médio/forte no indicador;
   confirmar a conexão principal definida pelo NetworkManager, não agregar rotas.
4. **Microfone:** com entrada de áudio disponível, indicador aparece no painel;
   ao silenciar, permanece com ícone mutado (comportamento atualizado na alpha.101).
5. **VPN:** perfil ausente esconde cartão; criar perfil VPN/WireGuard e confirmar
   retorno do cartão; excluir e confirmar remoção.
6. **Impressoras:** sem trabalhos exibir vazio; enviar um trabalho CUPS e
   conferir a lista; abrir `system-config-printer`. Sem `lpstat`, mas com manager,
   mostrar acesso e aviso de fila indisponível.
7. **DDC/CI:** testar dois monitores externos com `ddcutil` e acesso I2C; mover
   um slider e confirmar que só o seu monitor muda. Monitor sem suporte VCP 0x10
   não deve ter slider operacional. Se usar outro applet DDC/CI, evitar mover
   brilho nos dois simultaneamente.
8. **Mídias:** conectar pendrive não montado; montagem, desmontagem e ejeção
   normal; dispositivos internos nunca devem constar na lista.
9. **MPRIS:** iniciar/parar um player compatível; confirmar controles somente
   enquanto o player estiver ativo, e se Play/Pause/Anterior/Próxima funcionam.
10. **Compatibilidade:** temas Cinnamon/Mint-Y claro e escuro, monitores duplos,
    traduções pt_BR/es, ícones, foco e navegação sem overflow.

**Observação:** o roteiro não representa resultados executados. Nenhuma
integração nova foi testada com hardware real nesta entrega.

---

# Roteiro de validação no Cinnamon 6.6.9

**Estado: pendente no ambiente real.** Este roteiro não é um registro de testes já executados.
Faça a primeira sessão com os applets originais presentes e acesso local ao computador.

## 1. Carregamento sem alterações de estado

Instale como usuário comum, guarde o ID do backup e adicione manualmente o applet.
Observe se rede, volume, mudo e notificações permanecem como estavam.
Abra e feche o menu várias vezes, alterne modo agrupado/compacto e reabra as preferências.
Verifique mensagens no Looking Glass. Não reinicie toda a sessão como primeira solução.

## 2. Aparência e interação

Inspecione a grade com dois blocos por linha, o alinhamento à esquerda dos
ícones/títulos, os sliders e os quatro botões do rodapé; NENHUM botão ou texto
pode ultrapassar o limite do menu. Teste janela de largura reduzida (se possível)
e observe o comportamento em coluna única.  Teste o tema Cinnamon
ativo, outro tema claro/escuro e outro tema de ícones, sempre preservando suas preferências.
Verifique nomes longos em português e espanhol, caracteres acentuados e SSIDs que
contenham `<`, `&` ou aspas. Esses nomes devem aparecer como texto, não como marcação.
Teste Tab, Shift+Tab, Enter, Space, Esc, o seletor de dispositivos e o retorno de submenu.
Com o mouse, use Voltar e confirme que o popup CONTINUA ABERTO na página inicial.
Teste Luz noturna: seta > ligar/desligar > configurações; o botão de personalização
com ícone de controles deslizantes, no cabeçalho, deve abrir sempre as preferências
do próprio Control Center, em todas as páginas (distinto da engrenagem do rodapé).
Verifique o alinhamento de cartões vazios, seções, ações secundárias e
as etiquetas longas de "Desconectar" em português/espanhol.
Teste painéis superior, inferior e vertical; dois monitores; escala 100%/200%; menu
sem sair da área do monitor. Verifique se o arraste de sliders termina corretamente.
Acessibilidade com leitor de tela ainda precisa de verificação prática.

## 3. Áudio e microfone

Compare volume/mudo com o applet original. Troque saída entre alto-falantes, USB e HDMI
quando disponíveis. Conecte/desconecte fones com o menu aberto. Silencie o microfone e
altere seu volume: deve continuar silenciado. Teste alterações externas ao applet.

## 4. Rede, VPN e Bluetooth

Teste primeiro leitura do estado, depois uma rede Wi-Fi pessoal e um perfil salvo.
Verifique o agente de senha nativo, cancelamento de autenticação, senha incorreta,
ausência de redes e bloqueio físico do adaptador. A busca é limitada a uma solicitação
por 20 segundos; não deve haver varredura periódica com o menu fechado.
Verifique se a página Rede apresenta "Interfaces" com Ethernet e Wi-Fi,
com as ações Conectar/Desconectar e Ligar/Desligar legíveis. A lista de redes
e o botão Atualizar só devem aparecer quando o Wi-Fi estiver ligado. O controle
do rádio deve ser independente; abrir a página de rede não deve alterar conexões. Teste Ethernet
e Wi-Fi simultâneos e VPNs configuradas. Redes corporativas devem
encaminhar a configuração inicial ao editor nativo. Não teste desconexão por acesso remoto.
Para Bluetooth, confirme que clicar na área principal liga/desliga a energia
via Blueman e que clicar na seta abre os dispositivos pareados, sem alteração do
estado. O botão identificado abre o gerenciador nativo para pareamento.
O indicador só deve aparecer no painel quando houver dispositivo conectado.
O controle de energia exige o serviço Blueman; o emparelhamento inicial fica no gerenciador externo.

## 5. Capacidades opcionais

Em desktop sem suporte, não devem aparecer bateria ou controle de brilho fictícios.
Em notebook, compare bateria/brilho com os controles originais, incluindo suspensão e
retorno. Não perturbe deve acompanhar mudanças nas preferências do Cinnamon; luz noturna
deve respeitar o agendamento nativo. Verifique dispositivo USB montado, ejeção normal
e tentativa de desmontagem ocupada, sem forçar remoção ou ignorar mensagens.

## 6. Sessão e ciclo de vida

Salve documentos. Teste primeiro bloqueio; depois abra e cancele os diálogos de sair e
energia. Só confirme encerramento quando puder interromper a sessão. Remova e adicione
o applet várias vezes; não deve sobrar atalho nem ocorrer atividade de callbacks antigos.
Teste retorno de suspensão e retomada dos serviços sem reiniciar serviços de trabalho.
Observe uso de CPU/memória e abertura do menu com carga normal; ainda não há benchmarks.

## 7. Recuperação

Remova o applet do painel. Execute `./uninstall.sh` e confirme que outros applets e as
preferências permanecem. Restaure pelo ID informado e adicione novamente. Guarde sempre
o pacote extraído para usar seus scripts. Não apague backups até concluir a validação.

## Relato de um problema

Inclua versão do applet, resultado de `./diagnose.sh`, passos exatos, comportamento
esperado/observado e captura quando relevante. Revise os dados antes de compartilhar:
as capturas do menu podem mostrar nomes de redes e dispositivos. O diagnóstico não os coleta.

## 0.1.0-alpha.6 — UI/UX acceptance checklist

- Switch between Cinnamon, Mint-Y Aqua and Mint-Y Dark Blue. Ensure the native
  switches, focus rings, buttons and text remain readable without restarting
  the rest of the desktop.
- In Network, clicking the Ethernet name/status must NOT disconnect it. Only
  clicking the explicit Disconnect button should perform that operation.
- With Wi-Fi off, confirm the switch represents Off and no scan is triggered.
  With Wi-Fi on, verify nearby networks have separate Connect/Disconnect buttons.
- Night light and Do Not Disturb: test opening a page (read-only) and toggling
  with the switch (state change). The settings link must remain accessible.
- Output audio page: active output is indicated with a passive Selected badge.
  Device selector at home must truncate sanely and stack in a narrow popup.
- Resize/scale monitor or use a narrow panel; no actors may leave popup bounds.
- Test mouse and keyboard Tab/Enter focus. Return from detail pages should
  keep the popup open; Esc should return without modifying any service.
- Keep the native applets during this test. Run file updates outside the Cinnamon
  session and retain Control Center's configured instances; removing an instance
  deletes its settings. Use an installer backup for rollback.
