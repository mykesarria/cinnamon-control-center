# Em desenvolvimento — estados persistentes e revisão do player

- **Pastas organizadas (28/12/2026):** nenhum arquivo do applet mudou.
  - Testes Node divididos em `tests/network`, `audio`, `power`, `interface` e `system`; os de Python em `tests/python`.
  - Simulador de `verification/simulation` para `tests/simulation`; `verification/` fica toda fora do Git.
  - `npm run spices` monta a pasta do Cinnamon Spices em `dist/spices` e pode rodar o validador oficial.
- **Código antigo removido (28/12/2026):** só servia a versões alfa nunca publicadas e nada mais o alimentava.
  - Recuperação da conexão automática de rede (`links.ts` e o registro em `XDG_RUNTIME_DIR`): o applet não escreve mais
    `Autoconnect` em nenhum dispositivo.
  - Cópia única do antigo `UUID.json` para a primeira instância, e o campo `networking` do modo avião salvo. Quem ainda
    vier de uma versão tão antiga começa com as preferências padrão, e o modo avião não religa a rede cabeada.
  - `DrivesService.remove()`, `poweredAdapterPaths`, uma variável sem uso e os dois textos que sobraram.
- **Regras do Cinnamon Spices (28/12/2026):** o pacote passa no `validate-spice` (faltam `info.json` e `screenshot.png`).
  - O applet não substitui mais `Main.messageTray.add`. Com o Não perturbe ligado, a cópia só é guardada para um
    aplicativo que ainda tenha um aviso no histórico: o Cinnamon apaga a origem junto com o último aviso e não anuncia
    a nova. Os demais avisos recebidos nesse período se perdem, inclusive os críticos.
  - Bloqueio no Cinnamon 6.6 pelo `ScreenSaverProxy` do próprio Cinnamon; o programa de bloqueio escolhido pelo usuário
    é iniciado direto, sem `cinnamon-screensaver-command`. No 6.8 nada muda.
  - Traduções lidas de `~/.local/share/locale`; o pacote leva só os `.po` e o `.pot`, agora gerado (faltavam 25 textos).
  - `icon.png` próprio no lugar do campo `icon`; saiu o aviso de versão alfa das preferências.
- **Programas auxiliares fora da animação (23/12/2026):** criar o processo de impressoras ou de monitores leva 20 a 40 ms
  no Dell e caía no meio da abertura da janela, e antes de a página Impressoras aparecer. Agora começam depois do
  movimento, e não começam se a janela ou a página já fechou. Impressoras: 105 → 87 ms de código, 1º quadro 152 → 121 ms.
  `tests/helpers-after-motion.test.cjs`.
- **Recursos, medidos no Dell na bateria:** janela fechada, 0 trabalho e 0 disco em 12 s; aberta e parada, 0,3% de CPU e
  nenhum redesenho pedido; 12 ciclos de abrir e trocar 5 páginas sem aumento de memória, atores, arquivos ou timers. Abrir
  custa o mesmo que o menu iniciar do Mint e menos que o calendário. A 30 FPS nos testes, também com o applet fechado.
  Na tomada: abrir 74 ms de código e 84 ms até o 1º quadro (127 e 147 na bateria). Repintar sem parar: página Wi-Fi 60 FPS,
  janela inicial 43 a 48, tela inteira com o applet fechado 30; a GPU ficou em 300 de 1250 MHz, ocupada em ~45%.
  Modo de energia Equilibrado → Desempenho, alternados 2 vezes: tela inteira 30 → 58 FPS, janela inicial 40 → 60, 1º quadro ao
  abrir 84 → 61 ms, página Rede 58 → 35 ms. O teto de 30 FPS é da GPU em baixa frequência.
  A animação de abrir, no Equilibrado, dá 33 ms por quadro com opacidade, só deslizando, sem efeito ou com outra composição:
  o efeito não é a causa e ficou como está. Em Desempenho, todo movimento curto (0,3 s) após a tela parada também dá ~30 FPS,
  até repintar só o painel com o applet fechado; repintando por 1,8 s sem parar chega a 60. É do sistema, não do applet.
- **Página de Wi-Fi mais rápida (23/12/2026):** com muitas redes ao redor, a página travava ao abrir e durante a busca.
  O St calcula o estilo de todas as linhas quando a página aparece: agora ela abre com as que enchem a tela e completa
  o resto 3 a 3 depois da animação, já com lugar para a barra de rolagem (mudar a largura refazia todas). E cada rede
  avisava cada mudança em separado, refazendo o estado da rede inteira: os avisos de uma busca são respondidos juntos
  (250 ms), e o que não aparece na tela (`last-seen`, taxa) é ignorado. No Dell carregado, 40 redes fictícias: abrir de
  377 para ~135 ms de código, 1º quadro de 516 para ~210 ms; por busca, de 41 atualizações do estado para no máximo 6.
  `tests/wifi-page-speed.test.cjs`, simulação `network-burst`.
  Com Wi-Fi real no Dell (9 a 18 redes, carga ~3): abrir 45 ms de código, 1º quadro 119 ms; rolagem a 17 ms por quadro,
  igual a só repintar a janela; em 3 buscas de ~6 s, a maior parada foi de 76 ms, quando a lista nova chega.
- **Carga mais leve (23/12/2026):** o pacote tinha uma pasta `icons`, que o Cinnamon acrescenta à busca de ícones, e isso
  fazia a área de trabalho inteira recarregar os ícones duas vezes por recarga do applet. Os dois desenhos próprios
  agora ficam em `glyphs` e são abertos pelo caminho. No Dell carregado (carga 8 a 13), 4 recargas alternadas de cada:
  soma das pausas da tela de 2,7 s para 1,1 s (mediana), recargas de ícones de 2 para 0. `tests/packaged-icon.test.cjs`.
- Medido sem mudança: fechado, nenhum trabalho do applet em 20 s; abrir, 82 ms até o primeiro quadro; páginas, 78 a
  172 ms, com a mesma carga. Volume, microfone, brilho e bateria conferem com o sistema.
- **Mudo com os ícones Mint-X (23/12/2026):** esse tema desenha o mudo como ondas apagadas, e o botão parecia ligado.
  Ali o applet usa o ícone riscado do próprio Cinnamon (`xsi-…-muted`); os outros temas mantêm o seu, e trocar o
  tema de ícones atualiza painel e janela na hora. `tests/muted-icon.test.cjs`.
- Conferido no Dell, sem outro defeito: bolinha cinza em 12 temas (contraste de 3,2 a 4,1 com o cartão), 8 conjuntos
  de ícones em tema claro e escuro, e rolagem, setas e botão com som e microfone mudos.
- **Som ou microfone mudo:** a bolinha do controle também fica cinza, como a barra (continuava branca e parecia
  ligada). Ela não some nem vira um X: mostra o nível guardado e ainda pode ser movida. `tests/visual-audit.test.cjs`.
- **Conferência no Dell (22/12/2026; Cinnamon 6.6.9 em X11), com a versão abaixo instalada:** 12 páginas abertas,
  todo controle com nome próprio e o nome da página no botão Voltar. Brilho da tela, do monitor HDMI e do
  teclado, volume, microfone, mudo e modo de energia conferidos no sistema e devolvidos. Um fone USB plugado
  na hora apareceu sozinho. 40 aberturas: mediana de 94 ms com a máquina carregada (carga ~9), sem acumular
  atores. Não conferidos: suspensão, ejeção, bloqueio, tampa, carregador e troca de rede.
- **Três inconsistências relatadas (22/12/2026) — "Desligar…":** as reticências
  indicavam que o botão abre uma confirmação, mas "Encerrar sessão" faz o mesmo e não as tinha. Saíram.
- **Nome da entrada do monitor:** muitas placas de mesa alimentam a saída VGA com um sinal DisplayPort, e o
  driver só informa `DP-1`. Quando o EDID do monitor diz que a entrada dele é analógica, a página mostra
  "VGA". `tests/displays.test.cjs`. Falta confirmar no AMD.
- **Energia sem bateria:** o atalho "Energia" do modo de energia, com ícone de bateria, só aparece quando há
  uma bateria. Num PC que só tem a do mouse ou teclado sem fio, o cabeçalho mostra o ícone do aparelho, e a
  dica diz o nome dele, em vez de parecer a bateria do PC. `tests/power-improvements.test.cjs`.
- **Revisão no código dos pontos sem teste ao vivo — Bloquear no Cinnamon 6.8:** o botão sumia no Wayland.
  Agora o pedido vai ao controlador do próprio Cinnamon, que cuida da mensagem de ausência, do bloqueador
  personalizado e das restrições do administrador. O caminho do 6.6 não mudou. `tests/desktop-audit.test.cjs`.
- **Volta da suspensão:** (1) sair do modo avião não religava um Bluetooth USB, porque o sistema o detecta de
  novo como outro objeto; agora ele é reconhecido pelo endereço, e um rádio diferente continua desligado.
  (2) A primeira tentativa de Wi-Fi costuma falhar e a seguinte conecta: o aviso de falha automática espera
  10 s e só sai se a rede não voltar. (3) O brilho de um monitor externo que ainda estava acordando não
  aparecia até trocar o cabo; agora as duas aberturas seguintes procuram de novo.
  `tests/suspend-resume.test.cjs`, `tests/display-ddc-audit.test.cjs` e a simulação `suspend`, que falha
  quando qualquer uma das três correções é retirada.
- **Pendrive lento:** a ejeção era dada como falha depois de 5 minutos, mesmo com o sistema ainda gravando.
  Agora espera até 1 hora. O prazo de 5 minutos continua para montar. `tests/drives-audit.test.cjs`.
- **Leitor de tela:** ao abrir uma página pelo teclado ouvia-se só "Voltar"; agora também o nome da página.
  `tests/spoken-names.test.cjs` percorre 16 páginas e exige um nome próprio em cada controle.
- **Escala de 200%:** o deslize entre páginas andava metade da distância. As demais medidas já convertiam.
- **Rodada no Mint 27 (22/12/2026; Cinnamon 6.8.7 em X11, Intel HD 620, 1366×768) — layout pedido no meio
  do layout:** ao limpar uma lista longa de notificações, a barra de rolagem avisava a mudança durante o
  cálculo das posições e o applet desligava as setas ali mesmo, o que pedia outro cálculo (4 avisos do
  Clutter no log). As setas agora são atualizadas logo depois. `tests/small-screen-scroll.test.cjs`.
- **Temas sem cores de controle deslizante (Mint-X):** perguntar uma cor que o tema não define gravava dois
  avisos no log a cada leitura. A consulta agora é silenciosa. `tests/theme-css-labels.test.cjs`.
- Sem defeito nessa máquina: mouse e teclado reais (com volume, microfone e brilho de verdade), 6 temas,
  5 conjuntos de ícones, texto de 90% a 150%, painel nos quatro lados, Celluloid real, configurações e
  players inválidos, 28 notificações e as 16 simulações. No Cinnamon 6.8 o atalho com Super abre e fecha.
- `cc_session.py` fotografa também no 6.8, que não tem mais `org.gnome.Shell.Screenshot`; `cc_input.py` não
  clica em controle coberto ou rolado para fora; o teste da janela de botões espera a mensagem de erro
  em vez de 200 ms fixos (falhava com a máquina ocupada).
- **Primeira abertura mais rápida:** na primeira vez, o St calcula o estilo de cada elemento, e tudo acontecia no
  clique. Agora isso é feito 3 s depois de carregar (ou de trocar o tema), em fatias de até 6 ms, só para o que
  a tela inicial mostra; depois do login também lê o tema e ajusta a altura. Abrir antes cancela o preparo.
  Do clique ao primeiro quadro, num Cinnamon isolado: de 178–280 para 54–59 ms (768 px) e de ~260 para
  ~109 ms (600 px). `tests/first-opening.test.cjs`.
- **Tela inicial apertada sem precisar:** a primeira medida, feita sem o tema, fazia uma tela baixa usar o tamanho
  reduzido mesmo quando o normal cabia (468 px em 526). Com o preparo ela mede certo.
- **Cuidado ao medir:** cada recarga do applet deixa no Cinnamon um registro que carrega mais uma cópia do CSS a cada
  troca de tema; com 48 cópias a primeira abertura levava 2,4 s, contra 0,6 s num login limpo.
  `cc_session.py` só recarrega o tema quando o CSS mudou. `cc_input.py` espera o alvo parar antes de clicar:
  consultas pelo D-Bus passam na frente do desenho e devolvem posições que nunca aparecem na tela.
- **Teste num PC fraco (22/12/2026; AMD A10-9700, HD mecânico, Mint 22.3, 1366×768) — travada ao
  trocar de música:** numa tela baixa, cada capa ou título de outro tamanho refazia a tela inicial
  no tamanho cheio e a apertava de novo, com ~300 ms de Cinnamon parado. O applet guarda quanto o
  aperto economiza e calcula o resultado: ~40 ms. `tests/short-screen-content.test.cjs` compara o
  cálculo com a tentativa completa em 400 mudanças sorteadas.
- **Um só nível na tela:** ele fica na horizontal e não tem trilho para encurtar; o ajuste de altura
  tentava mesmo assim, sem ganhar espaço.
- **Temas claros, bloco aceso:** o texto secundário também fica em 4,5:1 sobre a cor do bloco ligado
  (media 4,1 a 4,4 em Mint-X e Mint-Y).
- **Simulação com WirePlumber 0.4 (Mint 22):** ele ignora o perfil "sem hardware" e abria as placas
  de som reais. Agora são desligadas também no formato antigo, e a simulação para se uma aparecer.
- **QA com mouse e teclado reais nessa máquina, sem defeito no applet:** cliques, arraste, roda, Tab, Esc,
  atalho, botões personalizados, janela de configurações, recarga, players e configurações inválidos e
  28 notificações. 150 aberturas, 480 trocas de página e 26 recargas não acumulam atores nem memória.
  Com Super no atalho ele abre, mas não fecha: o Cinnamon aciona o menu do Mint ao apertar Super (o
  applet de som nativo faz igual). `verification/visual-audit/cc_input.py` envia a entrada e se recusa
  a apertar o que corta a rede, bloqueia a tela ou troca de terminal virtual.
- Medido nessa máquina: carga de 0,9 a 1,2 s, abertura de 45 a 53 ms (menu do Mint: 103 a 129 ms).
- **Duas placas de rede (22/12/2026):** o botão Ethernet desligava as duas, mas religava só a
  primeira, mesmo quando só a segunda estava em uso. Agora voltam as que estavam ligadas. O
  registro é feito ao desligar: o NetworkManager responde antes de atualizar o estado da placa.
- **Temas que pintam os blocos** (`-cc-use-css-label-colors`, como os ZorinBlue): o ícone do bloco
  ligado sumia, porque era desenhado na mesma cor do fundo. Nesses temas a cor é a do tema.
- **Temas claros:** o ícone ligado é escurecido até 3:1 de contraste (media de 1,9 a 2,7 em Mint-L,
  Mint-Y e Mint-X) e o texto secundário fica em 4,5:1 (media de 3,3 a 4,4). Cores que já eram
  legíveis, como as dos temas escuros, não mudam.
- **Marca do item em uso** nas listas: usava `emblem-ok-symbolic`, que só existe no Papirus, e
  ficava em branco com os ícones do Mint e o Adwaita. `tests/icon_names_test.py` confere todos.
- **Texto do sistema maior (125%, 150%):** o título de um bloco que não cabe usa duas linhas em vez
  de ser cortado; as linhas das outras páginas reservam a mesma altura.
- Conferidos ao vivo, sem defeito: todas as configurações pelo mesmo caminho da janela de
  configurações, 9 temas, 6 conjuntos de ícones, painel nos quatro lados e de 24 a 60 px.
- **Testes reais e simulados (21/12/2026) — brilho:** o cinnamon-settings-daemon arredonda para
  baixo ao ler a tela: depois de gravar 43% ele informa 42%. Num painel de 96000 passos isso
  acontece com 80 dos 100 valores, e o controle descia 1% sozinho ao soltar. O applet mantém o
  valor escolhido enquanto a tela o conserva; mudanças feitas por fora aparecem como o serviço informa.
- **Rede sem nome visível:** uma rede (ou aparelho) com nome só de espaços ou caracteres
  invisíveis virava uma linha em branco. Agora aparece como "Rede oculta".
- **Som sem portas:** saídas virtuais e alguns aparelhos USB/Bluetooth não têm portas, e a
  libcvc grava um erro no log a cada pergunta (410 na simulação de som). O applet não pergunta mais.
- **Recarregar o applet:** o Cinnamon cria uma dica e um menu de botão direito por applet e não os
  destrói; cada recarga ou troca de painel deixava 17 atores na tela. O applet limpa os seus.
- **`verification/simulation/run.sh`:** roda os serviços do applet com as bibliotecas verdadeiras
  (libnm, libcvc) contra NetworkManager, BlueZ, UPower, ddcutil e PipeWire simulados, num
  barramento separado. Não toca na rede, no som nem na tela reais.
- **Auditoria completa (21/12/2026) — custo de atualizar o painel:** o painel aberto se
  atualiza a cada mudança de serviço (cada passo do volume, por exemplo). Gravar uma
  propriedade no Clutter custa ~30 µs mesmo com o valor igual; ler custa menos de 1 µs.
  `put()` e `enable()` só gravam o que mudou. No Dell, uma atualização sem mudança na tela
  inicial caiu de ~11 ms para ~5 ms, e nenhuma página redesenha nada (antes, 14 a 17 itens
  em Saída, Entrada, Teclado e Modo de energia). `tests/refresh-cost.test.cjs` exige zero
  gravações em 11 páginas.
- **Telas baixas:** cada atualização soltava e apertava a tela inicial de novo (26 trocas de
  classe e 24 de estilo). Agora só refaz a conta quando algo medido mudou.
- **Listas longas:** a lista de Wi-Fi (ou de rede cabeada) de uma página já fechada ainda
  dividia a altura com a lista visível, que podia ficar mais curta do que a tela permitia.
  Só contam as listas da página aberta.
- **Erros visíveis:** botões personalizados, Ajustes, gerenciadores, montagem de discos e
  conexão Bluetooth fecham o painel antes de agir; a falha ficava escondida nele. Agora sai
  uma notificação, uma vez. Um erro já visto some ao fechar o painel; problemas que continuam
  (serviço ausente, recuperação de rede) permanecem.
- **Rede:** o NetworkManager tenta de novo sozinho; a mesma falha automática avisa uma vez só
  e some quando a conexão funciona.
- **Painel fechado:** o applet não escuta mais o mouse e o teclado da área de trabalho.
- **Editor de botões:** Enter salva; na busca de aplicativos, Enter escolhe o primeiro
  resultado. "Selecionar" só fica ativo com um aplicativo visível escolhido.
- **Player:** um player escolhido na troca e depois fechado não volta escolhido ao reabrir.
- **Conferência visual das 16 páginas:** a explicação de uma página vazia (sem discos, sem
  VPN, sem Wi-Fi) quebra linha em vez de ser cortada, e o cartão dela usa a mesma linha das
  listas (ícone a 10 px, texto a 43 px). A seta dos blocos sem botão próprio (Redes virtuais)
  estava 2 px fora da coluna. Textos fora dos cartões começam todos a 2 px.
- **Leitor de tela:** o botão de escolher o dispositivo trocava de nome duas vezes a cada
  atualização; agora tem um nome só.
- **Microfone lembra o mudo:** o WirePlumber nem sempre restaura o mudo de uma
  entrada no login (e o padrão pode começar no microfone do headset). O applet
  guarda, por microfone, se você o deixou mudo (`muted-inputs` no arquivo de
  estado) e o silencia de novo ao iniciar. Só silencia; nunca liga um microfone.
- **Player — card do player usado por último:** com dois players pausados, o cartão
  mostrava o primeiro encontrado; pausar um vídeo passava o ▶ para outro player.
  Agora vale o que tocou (ou foi controlado) por último.
- **Player — busca pelo teclado:** setas ±5 s, Page Up/Down ±30 s, Home volta ao
  início (o slider do Cinnamon andava 10% da faixa por tecla).
- **Player — relógio:** atualiza na virada de cada segundo (antes pulava segundos).
- **Player — abrir o app:** o nome do player no topo do cartão abre o app (MPRIS
  `Raise`), quando o player permite; senão é só texto.
- **Player — visual:** ⏮/⏭ só com ícone, ⏸/▶ em círculo neutro.
- **Alinhamento:** grade única — cartões e linhas começam na borda do conteúdo, e
  todo ícone ou texto dentro deles fica 10 px para dentro. Cabeçalho (logo, Voltar,
  ajustes), setas de paginação, ícones dos blocos sem círculo, ações avançadas,
  botões dos títulos de seção, fechar notificação e fechar mídia passaram para essa
  linha (antes variavam de 0 a 17 px). O rodapé não passa mais 2 px da borda (tabela
  homogênea sem espaçamento) e os separadores invisíveis não ocupam mais 7 px cada.
  Larguras fixas do cabeçalho e da paginação descontam o próprio padding.
  `verification/visual-audit/cc_align.py` mede tudo ao vivo.
- **Botões de sessão (Bloquear, Ajustes, Sair, Desligar):** círculo de 40 px com o
  símbolo desenhado em ~16 px, o mesmo peso dos ícones dos blocos e dos níveis. Novo
  `opticalIcon`/`opticalIconSize`: mede o desenho real uma vez por tema de ícones (canal
  alfa, via Gtk.IconTheme) e escolhe o tamanho que dá esse desenho — Papirus 16, Mint-Y
  e Adwaita 17. Mede de novo ao trocar o tema de ícones; sem tema, volta a 24 px.
  (Uma versão intermediária com ícone 25 / círculo 49 ficou grande demais e foi descartada.)
- **Player — teste real com Firefox/YouTube:** pausar, retomar, busca pelo teclado, capa,
  título longo e duração de 2 h conferidos; posição bate com o `Seeked` do Firefox (<1 s).
  Corrigido: o nome do player sumia (rótulo com reticências preso em 1 px depois de trocar
  o texto — o St guardava a medida antiga); e o nome agora vem do atalho do menu, traduzido
  ("Navegador Web Firefox"), em vez do Identity informado pelo player ("Mozilla firefox").
  Limite do Firefox: depois de recarregar o applet, a linha do tempo só aparece quando o
  Firefox volta a informar a duração (ele não a envia sempre).
- **Player — linha do tempo:** trilho de 5 px e alça de 7 px (antes 4 / ~6,7 do tema),
  mais próxima dos sliders de nível; a cor de destaque continua. Uma prévia de redesenho
  compacto (uma linha, sem cabeçalho) foi testada ao vivo e recusada: o layout do cartão
  fica como está, só o slider foi aproveitado.
- **Player — opção "Linha do tempo da mídia":** "Cor de destaque" (padrão) ou "Sem cor",
  como a opção dos ícones dos blocos. Sem cor, a parte tocada usa a cor do texto do tema
  (branca no escuro, escura no claro); só a linha do tempo muda, os sliders de nível
  mantêm o destaque. Conferido ao vivo pelo mesmo caminho da janela de configurações.
- **Sliders seguem a cor do tema:** a leitura da cor do tema usava o slider de Volume, que,
  mudo, carrega o cinza do próprio applet; o cinza não conta como destaque e o applet caía
  sempre no azul padrão. Agora a leitura tira o estilo do applet antes de ler e o devolve
  depois. Conferido ao vivo: Mint-Y verde, Mint-Y-Dark-Red vermelho, Mint-L verde-oliva.
  No tema padrão "Cinnamon" o slider do tema é branco (neutro), então continua o azul.
- **Player — margens:** 18 px nas laterais e 12 px em cima/embaixo (antes 10; 14 ainda
  parecia apertado, comparado ao vivo com 18 e 20). O
  player é o cartão que enche a largura toda (capa, título de duas linhas, tempos), e
  10 px o deixavam encostado na borda. Ícone, capa, tempos e × ficam todos a 18 px.
- **Botões de sessão — área de clique:** cada botão ocupava a coluna inteira (105×64 px);
  agora tem o tamanho do círculo e do nome (52–60 px), centralizado na coluna.
- **Ferramenta de instalação:** depois de recarregar o applet, repete o fluxo de troca de
  tema do Cinnamon (`loadTheme` + `theme-set`); sem isso o St mantinha estilos em cache e
  mudanças de CSS não apareciam.
- **Desligar — vermelho ao passar o mouse:** fundo vermelho suave (20%) e símbolo vermelho
  no hover e no foco do teclado (30% ao clicar); parado, igual aos outros três. É a única
  cor fora do cinza neutro no CSS, documentada como exceção no teste de cores; não segue
  o destaque do tema (vermelho aqui é "cuidado", não "ligado").
- **Rede — ponte de máquinas virtuais não conta como conexão:** o libvirt (`virbr0`) e o
  Docker deixam pontes "conectadas (externamente)" sem rota para fora; com o Wi-Fi caído, o
  applet diria "Conectado" com ícone de cabo. Agora ponte, VLAN e túnel só contam quando
  carregam a conexão principal (ex.: Ethernet dentro de `br0`). Continuam listados em
  "Redes virtuais".
- **Rede — textos:** separador "·" também nas linhas de Wi-Fi ("70% · Protegida") e no
  nome da Ethernet, como no resto do applet; "Bridge" traduzido para "Ponte" (termo do
  NetworkManager em pt_BR).
- **Rede e Wi-Fi — auditoria ao vivo (só leitura):** lista do applet cruzada com `nmcli`
  (mesmas redes, conectada no topo, ordem por sinal, cadeado só nas protegidas), Ethernet
  sem cabo, busca manual (~5 s, sem erro). Não testado ao vivo para não derrubar a
  conexão: ligar/desligar Wi-Fi, trocar de rede, senha e rede oculta (cobertos por testes).
- **Ícones das páginas seguem os blocos:** as linhas das páginas (redes Wi-Fi, dispositivos
  Bluetooth, monitores, modos de exibição e a linha com interruptor) usavam sempre o ícone
  em círculo, preenchido com o destaque quando ativo, mesmo com os blocos em "Somente o
  ícone". Agora seguem a opção "Ícones dos blocos": ícone solto na linha de 10 px (com a
  cor de destaque quando ativo), "sem cor" (cor do texto do tema) ou "em círculo" (como
  antes). Conferido ao vivo nos três estilos em Wi-Fi, Bluetooth e Monitores.
- **Redes virtuais — veth do Docker/LXC:** cada contêiner cria um par `veth` sempre ativo;
  eles apareciam na página de Ethernet como "Conectado" e, como a ponte, fariam o applet
  dizer "Conectado" sem internet. `veth` e `dummy` agora ficam fora das listas e do estado.
- **Bluetooth — aviso cortado:** "Adaptador desligado" era cortado em 95 px numa linha sem
  botão; sem botão ao lado, o aviso usa até 150 px.
- **Bluetooth — auditoria ao vivo:** applet cruzado com `bluetoothctl` (adaptador, bloqueio
  rfkill, dispositivo pareado, controle direto pelo BlueZ sem Blueman); ligar e desligar
  pelo applet confirmado pelo BlueZ em <1 s nos dois sentidos, terminando desligado como
  estava. Conectar a TV pareada não foi testado (mudaria a saída de som).
- **Listas de escolha mais fáceis de ler (Wi-Fi, rede, Bluetooth, dispositivos de som):**
  - Redes Wi-Fi salvas aparecem logo depois da conectada, antes das redes desconhecidas, com
    "Salva · Protegida" no subtítulo. "Salva" usa o mesmo teste do botão conectar (um perfil do
    NetworkManager válido para aquele ponto de acesso), então ela conecta sem pedir senha.
  - O "73%" saiu do subtítulo: o ícone de barras já mostra o sinal, e leitores de tela recebem
    "Sinal 73%" na descrição da linha.
  - Enquanto uma lista está aberta, as linhas não trocam de lugar quando o sinal ou o estado muda;
    itens novos entram no fim e os que somem saem do lugar. A ordem é refeita ao abrir a página de
    novo, ao reabrir o menu ou ao clicar em atualizar.
  - O applet não altera perfis, prioridades ou permissões do NetworkManager; só mostra e conecta
    ao clicar.
- **Rede cabeada com ponte (máquinas virtuais) — religar no perfil certo:** com dois perfis para o
  mesmo cabo (o da ponte e o antigo), desligar e ligar podia ativar o antigo. Com a ponte ainda
  ativa e o mesmo endereço fixo nos dois, a rede não funcionava. O applet escolhia pela data do
  último uso, mas um perfil criado durante a sessão pode aparecer sem essa data. Agora volta ao
  perfil que estava em uso; sem essa informação, prefere o de uma ponte ou agregação já ativa; só
  depois usa a data. Nenhum perfil do NetworkManager é alterado (`tests/wired-bridge.test.cjs`).
  Confirmado no log do NetworkManager do incidente (21/12): perfil antigo ativado ao religar.
- **Cabo sem sinal dentro de uma ponte:** o NetworkManager mantém a porta "ativada" mesmo sem cabo,
  e o applet mostrava "Conectado". Agora mostra "Cabo desconectado".
- **Troca de página mais leve:** o foco do teclado descansava no contêiner de todo o menu, e o St
  recalculava o estilo de tudo dentro dele duas vezes por troca (cerca de 230 elementos; agora 6).
  O foco agora descansa num elemento vazio (`focusRest`), sem mudar Tab, Esc nem a aparência. O
  limite de altura do corpo só é escrito quando há rolagem, pelo mesmo motivo
  (`tests/focus-rest.test.cjs`, `tests/small-screen-scroll.test.cjs`).
- **Animações curtas, no estilo do Cinnamon** (`src/ui/widgets/motion.ts`):
  - Trocar de página (início → Wi-Fi, voltar, página de botões, página de níveis): a página nova
    entra deslizando 16 px com fade em 180 ms. Avançar vem da direita, voltar da esquerda
    (invertido em idiomas da direita para a esquerda). Não é carrossel: a página antiga some na
    hora e a altura do menu continua mudando sem animação.
  - Linhas novas numa lista já aberta (uma rede que aparece, um dispositivo que conecta) surgem
    com fade de 150 ms. As linhas montadas junto com a página e as que já estavam lá não piscam;
    as que saem somem na hora.
  - Ligar/desligar: a transição de cor dos blocos e linhas passou de 100–120 ms para 150 ms, e o
    ícone que muda (Wi-Fi desligado → ligado) entra com fade.
  - "Conectando…": o ícone do bloco (Wi-Fi, cabo, VPN) e o da linha (Wi-Fi, cabo, VPN,
    Bluetooth) pulsam suavemente até conectar ou falhar.
  - Só mudam opacidade e deslocamento visual, nunca tamanho ou layout, e nada reage a sinais de
    alocação. Com as animações do sistema desligadas, ou com o menu fechado, tudo troca na hora;
    um menu fechado no meio de uma animação deixa a página assentada para a próxima abertura.
  - Conferido ao vivo no Cinnamon 6.6: a página entra de 0/16 px e chega a 255/0 em <400 ms;
    voltar entra de −16 px.
- **Botões personalizados — escolher aplicativo e validar com segurança:** o editor ganhou
  "Escolher aplicativo…", que lista os aplicativos instalados (Flatpak incluído) e preenche
  nome, ícone e o ID `.desktop`. O botão abre o aplicativo pelo ID, nunca por caminho nem por
  linha de comando. Para comandos digitados, o editor e o applet aplicam as mesmas regras:
  - sem shell: `&&`, `|`, `;`, `>`, `$(…)`, `` ` `` e `$VAR` são recusados com a dica
    `sh -c '…'`, em vez de virarem argumentos soltos;
  - `sudo`, `su` e `doas` são recusados (precisam de terminal; a dica é usar `pkexec`);
  - caminhos relativos são recusados; `~/` é expandido para a pasta pessoal;
  - um caminho completo precisa apontar para um executável que só você ou o root possam alterar,
    numa pasta que outros usuários não possam alterar (pastas com sticky bit, como `/tmp`, são
    aceitas). Links simbólicos são seguidos (até 8 saltos) e a pasta de cada salto também é
    checada;
  - o programa roda a partir da pasta pessoal e exatamente o arquivo verificado é executado.
  O erro agora diz qual botão falhou e por quê ("Firefox: Aplicativo não instalado."), sem
  mostrar nem registrar o comando. O bloqueio de linha de comando da política do sistema
  continua desativando os botões de comando; os de aplicativo seguem a política como os do menu.
- **Cinnamon 6.8 declarado:** `cinnamon-version` agora lista `6.6` e `6.8`. Testado no
  Linux Mint 27 beta (Cinnamon 6.8.7, Wayland): o applet carrega sem erros e reconhece
  rede, Wi-Fi, modo avião, modo de energia, brilho, áudio, luz noturna e notificações.
  Bateria, limite de carga, Bluetooth e DDC não foram testados, porque a máquina não tem
  esse hardware. O README agora explica que o Cinnamon trata cada valor como versão
  mínima.
- **Telas baixas — encolher antes de rolar, e rolar com cara de continuação:** em telas
  pequenas a central ganhava uma barra de rolagem grossa colada nos cartões, que tirava
  8 px de largura deles, e um corte seco que parecia defeito. Agora, na ordem:
  1. a página inicial aperta o espaçamento (12 → 8 px) e os blocos (Wi-Fi, Bluetooth…
     de 60 → 52 px, linhas a 6 px);
  2. o trilho dos níveis verticais encurta (128 px até 66 px) só o bastante para caber;
  3. se ainda não couber, o corpo rola. "Dispositivos removíveis" e "Impressoras" rolam
     junto; Bloquear, Ajustes, Sair e Desligar ficam fixos. As bordas esmaecem onde o
     conteúdo continua, a barra tem 4 px e fica na margem direita (5 px dos cartões, sem
     estreitá-los). Setinhas ficam do lado onde há mais conteúdo: abaixo da área, apontando
     para baixo, enquanto houver mais embaixo; acima, apontando para cima, depois de rolar
     (no meio aparecem as duas). Cada uma rola 80% da área para o seu lado. (Uma primeira
     versão tinha só a seta de baixo, que virava para cima no fim; ficava sem sentido.)
     O trilho dos níveis fica em 72 px quando a página vai rolar de qualquer jeito.

  Medido no Cinnamon real (1080p, altura simulada): 1080 e 900 sem mudança, 800 cabe só
  encolhendo (trilho 94), 768/720/600 rolam. Em 1024×576 real rola, com as setas nos dois
  lados. No Linux Mint 27 beta (Cinnamon 6.8.7, Wayland, 1366×768) cabe sem rolar (trilho 114). O cartão de brilho deixou de ter rolagem
  própria: ficava 40 px mais baixo que o de som e duplicava a rolagem. As faixas das
  setas só aparecem ou somem no cálculo de layout, nunca pelo sinal de rolagem (ao rolar, a
  seta só fica transparente), e esse cálculo tem trava contra reentrada (uma prévia ao vivo que fazia o contrário travou o PC). O
  slider de tamanho fixo agora invalida a própria linha ao mudar o trilho: o Clutter não
  repassava uma segunda mudança no mesmo ciclo, e os cartões ficavam com a altura antiga.
- **Auditoria visual (Impeccable):** todas as 15 páginas do menu foram capturadas e
  medidas ao vivo (posição, largura e distância entre os grupos). Três correções:
  - **Texto dos blocos cortado cedo demais:** o subtítulo do Wi-Fi aparecia como
    "Rede-longa-2...." com 40px livres. O Muffin informava como largura natural uma medida
    antiga já cortada (67px, contra 80px do texto inteiro), e o rótulo alinhado à esquerda
    recebia só essa largura. Título e subtítulo agora ocupam a coluna de texto inteira (o
    texto continua começando à esquerda) e só cortam quando realmente não cabem.
  - **Ritmo vertical:** Wi-Fi, Ethernet e Notificações usavam 8px entre os grupos; as outras
    páginas, 10px. Agora todas usam 10px.
  - **Títulos repetidos:** "Modo de energia" e "Dispositivos removíveis" repetiam o título
    da página logo abaixo dele. Um título de seção igual ao da página não é mais mostrado;
    os que acrescentam informação (por exemplo "Impressoras e trabalhos") continuam.
  - **Notificações vazias:** a lista vazia (altura 0) continuava visível e dobrava o espaço
    acima de "Nenhuma notificação"; agora fica oculta enquanto não houver notificações.
- **Tema — destaque um tema atrasado:** ao trocar de tema com o menu fechado (por exemplo
  Mint-Y → Mint-Y-Aqua), o destaque continuava com a cor do tema anterior até a próxima
  troca. Causa: o tema era relido ao abrir, antes de o menu estar na tela, quando o St ainda
  entrega o estilo antigo; a releitura após o mapeamento só acontecia se a cor do texto
  mudasse, e os temas Mint-Y claros têm a mesma cor de texto. Agora, se a leitura foi feita
  com o menu oculto, ela é refeita assim que o menu aparece. Reproduzido ao vivo antes
  (verde → rosa, azul → verde, rosa → azul) e conferido depois (cada tema com a sua cor,
  com o menu fechado e aberto); teste escrito antes e visto falhar com o mesmo sintoma.
- **VPN — falha do serviço com mensagem própria:** quando o plugin de uma VPN falta, cai
  ou não inicia (motivos `SERVICE_START_FAILED` e `SERVICE_STOPPED` do NetworkManager), o
  applet dizia só "Não foi possível conectar ou desconectar a rede". Agora diz "O serviço
  de VPN não pôde iniciar. Verifique se o plugin desta VPN está instalado." (teste
  escrito antes e visto falhar pelo motivo certo).
- **Bluetooth e VPN — auditoria:** ao vivo, só leitura: BlueZ (adaptador desligado, sem
  bloqueio rfkill, TV LG pareada e confiável, desconectada) bate com o applet; o rádio não
  foi ligado porque a TV confiável poderia reconectar e trocar o áudio. Sem Blueman em
  execução, o liga/desliga usa o BlueZ direto; "Parear ou remover" abre o
  `blueman-manager`. VPN: nenhum perfil no sistema (plugins OpenVPN e PPTP instalados),
  então o botão VPN fica oculto, como esperado. Nova varredura simulada de dados do BlueZ
  (bateria fora da faixa, ícone malicioso, nome com caracteres de controle, perfis de
  áudio, mouse, celular e controle de jogo).
- **Wi-Fi — barras de sinal iguais às do Cinnamon:** o applet usava os limites 75/55/35/15 e
  o Cinnamon e o GNOME usam 80/55/30/5. A mesma rede podia aparecer com uma barra a menos
  ou a mais (34% era "fraco" aqui e "ok" no Cinnamon). Agora são os mesmos limites (teste
  escrito antes da correção e visto falhar).
- **Wi-Fi, Ethernet e painel — auditoria (refeita):** ao vivo, só leitura (nenhuma rede
  ligada ou desligada): as redes Wi-Fi da página batem com o `nmcli` (ordem por sinal,
  mesmo nome com dois pontos de acesso agrupado, aberta/protegida), o sinal da rede atual
  (69%) e o ícone do painel batem, a Ethernet sem cabo (`enp2s0`, r8169) aparece
  desativada sem foco. Painel: ordem dos ícones segue os atalhos, dica lista cada estado,
  popup 2 px acima do painel e inteiro dentro do monitor. Nova varredura simulada: 4
  bordas × 2 modos × porcentagem × bateria, incluindo virar o painel com o applet ativo.
- **Configurações do applet — interruptor duplicado:** "Iluminação do teclado" aparecia em
  Atalhos e de novo em Mais controles › Volume e brilho, ambos ligados à mesma chave
  (`show-keyboard`), que controla um atalho, não um controle deslizante. Ficou só em Atalhos.
- **Configurações do applet — auditoria:** ao vivo: as cinco páginas da janela (Geral,
  Atalhos, Botões personalizados, Tamanho, Mais controles) e o arquivo salvo da instância
  batem com o esquema (todas as chaves presentes, nenhuma sobrando). Novos testes: todas
  as opções recebem valores hostis (nulo, NaN, negativos, enormes, texto de 5000
  caracteres, caracteres de controle, tipos trocados) sem erro, com largura, ícone do
  cabeçalho e botões por página dentro dos limites; e cada chave aparece uma única vez
  na janela, sem opção inalcançável.
- **Sessão, Bloquear, Sair e Desligar — auditoria (sem mudanças):** ao vivo, só leitura
  (nada foi bloqueado, encerrado nem desligado): sessão X11, nenhuma restrição em
  `org.cinnamon.desktop.lockdown`, protetor de tela parado mas ativável pelo D-Bus
  (`Lock(s)`, que só responde com a tela já travada), `org.gnome.SessionManager` com
  `Logout(u)` e `Shutdown()`, confirmação de saída ligada, um inibidor (suspensão) de
  outro app. O applet chama `Logout(0)`, que mantém a confirmação do Cinnamon, e o diálogo
  nativo de desligar, que já lista inibidores e oferece suspender/reiniciar. Novo teste:
  "Sair" e "Bloquear" seguem `disable-log-out` e `disable-lock-screen` ao vivo com o menu
  aberto e voltam quando a política é retirada.
- **Mídia — arquivo sem título:** quando o player não informa título, o cartão mostrava
  "Reprodutor de mídia" mesmo sabendo o arquivo. Agora usa o nome do arquivo local ou de
  rede ("Minhas férias"); endereços de páginas (YouTube etc.) não viram título, e o título
  real sempre tem prioridade.
- **Mídia e player — auditoria:** sem players abertos no sistema, a checagem ao vivo usou
  um player MPRIS de teste, silencioso, no D-Bus real: título longo em duas linhas, vários
  artistas, capa, nome e ícone do app pelo DesktopEntry, Pausar, Próxima, busca na barra
  (SetPosition 2:02 de 4:05), velocidade 2×, player sem controle (botões e barra
  desativados), parado (cartão some) e pausado (volta). O player de teste foi encerrado.
- **Impressoras — avisos legíveis:** motivos comuns do CUPS/IPP apareciam crus
  ("Aviso da impressora: media-low"). Agora têm texto: Pouco papel, Coloque papel, Sem
  toner, Sem tinta, Reservatório de resíduos cheio, Bandeja de papel ausente, Bandeja de
  saída cheia, Cilindro perto do fim da vida útil, A impressora não responde, Fila de
  impressão cheia, Driver da impressora ausente e outros. Motivos desconhecidos continuam
  visíveis com o código.
- **Dispositivos removíveis — volumes do mesmo aparelho:** um pendrive com várias
  partições aparecia como linhas soltas ("Linux Mint 27…" e "writable"), mas "Ejetar"
  retira o aparelho inteiro. Agora cada linha mostra o nome do aparelho ("USB DISK 2.0 ·
  Remover este dispositivo com segurança") quando ele tem mais de um volume listado.
- **Removíveis e impressoras — auditoria:** ao vivo, só leitura: `lsblk`/`gio mount -l`
  (pendrive USB com 2 volumes, a partição EFI de 5,5 MB que o GIO oculta, disco NVMe
  interno excluído) e `lpstat -t`/pycups (3 impressoras de rede, padrão correta, sem
  trabalhos, avisos de papel) batem com o applet. Nada foi montado, ejetado nem impresso.
- **Monitores — mesmo nome nas duas listas:** o controle de brilho DDC/CI mostrava o
  código do modelo vindo do `ddcutil` ("T23i-30") enquanto "Telas conectadas" mostrava
  "Lenovo Group Limited 23\"". Agora o brilho usa o nome do Cinnamon, casado pela
  identidade EDID (fabricante:modelo:série, a mesma que o `ddcutil` informa); monitores
  sem correspondência mantêm o nome do `ddcutil`.
- **Monitores — legenda curta no início:** "Monitores externos" não cabia na coluna de
  brilho e virava "Monitores exte…"; agora é "Monitores".
- **Monitores — termo único:** "Somente tela integrada" passou a "Somente tela embutida",
  o mesmo termo que o Cinnamon usa para a tela do notebook.
- **Monitores — auditoria:** ao vivo, só leitura: Muffin (eDP-1 principal + HDMI-1,
  1920 × 1080 · 60 Hz, modo Estender, atalho Super+P), `xrandr`, `ddcutil 2.2` (HDMI no
  barramento i2c-4, brilho 10/100; a tela do notebook aparece como "Invalid display" no
  `ddcutil` e é corretamente ignorada) e a luz da tela (`intel_backlight` 58368/96000 =
  60%) batem com o applet. Nenhum modo de tela foi trocado e nenhum brilho foi escrito.
  Simulados: saídas variadas do `ddcutil` (inválido, fantasma, USB, barramento repetido,
  nome com caracteres de controle) e leituras de brilho fora da faixa.
- **Luz noturna — horário da próxima mudança:** "Agendada" e "Ativa agora" não diziam
  quando. Agora o estado segue a agenda do Cinnamon: modo manual "Começa às 20:30" /
  "Ativa até 06:00"; pôr do sol "Começa ao pôr do sol" / "Ativa até o nascer do sol"; modo
  "sempre" continua "Ativa agora". Hora no formato do relógio local; hora inválida volta ao
  texto simples.
- **Brilho do teclado — lista curta:** teclados com 6 a 20 níveis viravam uma lista de 7 a
  21 linhas ("0%, 5%, 10%…"). Agora a lista vale até 5 níveis (6 opções) e acima disso
  aparece o controle deslizante, que já era usado acima de 20.
- **Luz noturna e teclado — auditoria:** ao vivo, só leitura: Luz noturna (modo "sempre",
  4100 K, ativa) e a luz do teclado Dell (`dell::kbd_backlight`, 3 níveis) batem com o
  `gsettings`, o daemon de cor e o UPower 1.90.9 (sem `EnumerateKbdBacklights`, o applet
  usa o caminho único legado). Simulados: teclados de 1 a 255 níveis, liga/desliga
  lembrando o nível, dois teclados (notebook e externo) com escolha, Fn externo,
  pausa até amanhã e daemon ausente. Mouses, fones e outros periféricos RGB: o sistema não
  os entrega ao applet (o UPower só expõe luz de teclado; RGB exige OpenRGB ou ratbagd, que
  não estão instalados), e o applet não inventa controles para eles.
- **Não perturbe guarda as notificações, como no GNOME:** o Cinnamon descarta na hora
  toda notificação que chega com o Não perturbe ligado (inclusive as críticas), e ela nunca
  chegava ao histórico. Agora o applet copia título, texto, aplicativo, ícone, urgência e
  hora na chegada e, se o Cinnamon a descartou por causa do Não perturbe, guarda a cópia na
  central. As cópias não têm botões de ação (a notificação original já não existe), podem
  ser apagadas uma a uma ou pela lixeira, contam no número do painel, e as críticas e
  importantes levam o aviso. Ficam só na memória da sessão (sobrevivem a recarregar o
  applet, nunca vão para o disco; até 100). O Cinnamon continua decidindo o que aparece
  na tela: nada é exibido durante o Não perturbe. Testado ao vivo com `notify-send`.
- **Notificações e Não perturbe — auditoria ao vivo, sem correções:** contagem, urgência
  alta (aviso no cabeçalho), horários, histórico após recarregar e o contador
  `extensionsHandlingNotifications` (applet + lista de janelas agrupada) batem com o
  Cinnamon. Não perturbe ligado e desligado pelo applet: `display-notifications`, botão,
  linha e ícone do painel acompanham, e o estado foi restaurado.
- **Áudio — portas sem nada conectado:** a lista de saídas mostrava "HDMI / DisplayPort 2"
  e "3" sem tela ligada, e a de entradas o "Headset Mono Microphone" com a entrada do fone
  vazia. O Cvc só anuncia portas disponíveis, mas a varredura dos fluxos de áudio as
  readicionava. Agora uma porta indisponível só aparece se for a que está em uso — as
  listas batem com o applet de som do Cinnamon.
- **Áudio — volume acima de 100%:** o applet ignorava a opção "Permitir volume acima de
  100%" do Cinnamon. Com a opção ligada, o controle vai até 153% (o máximo do Cinnamon);
  com ela desligada, um volume de 130% posto pelas teclas aparece como "130%" em vez de
  "100%". Mexer no controle não corta mais o volume para 100%. Microfones nunca são
  amplificados.
- **Áudio — auditoria ao vivo:** applet cruzado com `pactl` (PipeWire 1.4.2): saída e
  entrada padrão, volumes, mudo, portas e o perfil da placa batem; nenhuma troca de
  dispositivo nem mudança de volume feita ao vivo.
- **Energia — separador:** textos de bateria, limite de carga e pedidos de aplicativos usam
  " · " como as redes ("63% · Carregando · 46 minutos até completar a carga").
- **Modo de energia — "Limitado" só em Desempenho:** o power-profiles-daemon informa a
  degradação (calor, notebook no colo) qualquer que seja o modo ativo; o botão dizia
  "Equilibrado - Limitado". Agora o aviso no botão aparece só com Desempenho ativo; a
  página continua explicando por que Desempenho está limitado. Vários motivos separados
  por vírgula viram o aviso genérico em vez de nenhum reconhecido.
- **Energia — auditoria ao vivo:** applet cruzado com `upower -d` e `powerprofilesctl`
  (63%, carregando, 46 min, ícone, três perfis, Equilibrado, sem pedidos de aplicativos).
  Simulados: descarga com tempo, menos de 1 min, carga, cheia, sem carregar, avisos de
  bateria baixa e crítica, estado desconhecido e nível aproximado. O limite de carga
  segue oculto no UPower 1.90.9, que não anuncia a capacidade (decisão do alpha.70).
- **Modo avião — só rádios, como no GNOME e no Windows:** o modo desligava a rede inteira,
  inclusive o cabo, e uma VPN sobre o cabo caía junto. Agora desliga só o Wi-Fi e o
  Bluetooth; Ethernet e VPN pelo cabo continuam, e a página de rede funciona normalmente
  durante o modo. Ligar o Wi-Fi durante o modo religa só o Wi-Fi e mantém o Bluetooth
  desligado até sair do modo. Um computador só com cabo e sem Bluetooth não mostra mais o
  botão (não há rádio para desligar). Um modo salvo por versão anterior religa a rede
  cabeada ao iniciar e mantém os rádios desligados. Removido o código que pausava as
  conexões e guardava o "autoconectar" (cerca de 260 linhas) e os testes dele; um registro
  antigo desse tipo ainda é recuperado no início.
- **Modo avião — chave física do Wi-Fi:** se a chave de hardware bloqueasse o Wi-Fi durante
  o modo, sair dele não religava o Wi-Fi, e ele seguia desligado depois de destravar a
  chave. Na saída do modo, o applet agora registra "Wi-Fi ligado" mesmo sob bloqueio (o
  NetworkManager guarda a escolha e liga o rádio quando a chave volta). Fora da saída, um
  Wi-Fi bloqueado por hardware continua sem controle pelo applet.
- **Modo avião — auditoria:** desenho revisado (desligava rede, Wi-Fi e Bluetooth; guarda o
  estado anterior; sobrevive a reinício; saída seletiva mantém o Bluetooth). Ao vivo, só
  leitura: rfkill, `nmcli radio` e o estado do applet batem; não há serviço de rfkill no
  Cinnamon (no GNOME o `gsd-rfkill` atende a tecla de avião). Simulados: bloqueio por
  hardware durante e antes do modo, rede religada por outra ferramenta durante o modo.
- **Player — vários players:** seletor "‹ 1/2 ›" no cabeçalho do cartão; a escolha vale
  até outro player começar a tocar. Some quando há só um.
- **Player — capa:** a caixa segue o formato da capa (64 px quadrada, até 88 px
  larga); capas quadradas não flutuam mais no meio de uma caixa larga.
- **Player — sem artista:** a linha vazia sob o título some.
- **Player — alinhamento:** ícone do player, capa, tempo e × na linha interna de
  10 px; "abrir o player" indica hover/foco com sublinhado, sem padding lateral.
- Teste novo: o CSS não usa margem negativa (o St calcula tamanho infinito).
- `verification/visual-audit/fake_mpris.py`: player MPRIS silencioso para testes ao vivo.

---

# Em desenvolvimento — UX (parte 3: painel, notificações e foco)

- **Correção real do repasse de foco:** `passFocusOn` usava `St.DirectionType`, que
  não existe no Cinnamon; o erro era engolido e o foco ia sempre para o último
  recurso. Agora usa `Gtk.DirectionType` (como o resto do applet) e procura o
  próximo controle de dentro para fora, um contêiner por vez (o St pula o resto do
  contêiner de onde a navegação parte). O simulador dos testes não define mais um
  `St.DirectionType` falso. Conferido ao vivo: seta de página → "Página anterior";
  modo de energia → linha vizinha; última notificação → "Configurações de notificações".
- Notificações: dispensar pelo teclado passa o foco ao "Dispensar" da notificação
  que assumiu o lugar (ou da nova última), então Enter repetido limpa a lista; antes
  o foco ia para o título (texto). `enable()` aceita um destino de último recurso.
- Notificações: horário relativo — "14:31" hoje, "Ontem, 14:31", "02/10, 08:00" no
  ano, data completa antes (`notificationTime`).
- **Modo avião e Bluetooth:** ligar o Wi‑Fi (ou uma rede cabeada) com o modo avião
  ativo saía do modo e descartava em silêncio o registro do Bluetooth, que ficava
  desligado para sempre. Agora, como nos celulares, a rede escolhida volta e o modo
  avião continua só para o Bluetooth (subtítulo "Bluetooth desligado"); desligar o
  modo religa o Bluetooth sem mexer na rede. Ligar o Bluetooth por outro meio encerra
  o modo. Esse estado sobrevive a um reinício do Cinnamon (antes era descartado se a
  rede já estava ligada). O Bluetooth ligar sozinho no boot é do BlueZ
  (`AutoEnable`, padrão do sistema), não do applet.
- **Nome do produto:** segue o glossário do próprio Cinnamon para "Control Center":
  "Centro de Controle" (pt_BR) e "Centro de control" (es) em dica do painel, lista de
  applets, menu de contexto e preferências (antes: "Control Center", "central de
  controle(s)", "la central"). Teste `product-name` impede divergência.
- Painel: o volume fica logo antes do microfone (ícones e dica); o brilho continua
  ao lado da bateria.
- Ícones dos blocos: nova opção "Somente o ícone, sem cor" (`tile-icon-style: mono`):
  ícones na cor do texto do tema, brancos em temas escuros e pretos nos claros; o
  fundo do bloco continua indicando o estado.

---

# Em desenvolvimento — acabamento visual (grupo A)

Mais perto de painéis modernos, sem sair do estilo do Cinnamon e sem cores fixas
(o CSS continua só com cinzas neutros; cores vêm do tema).

- Grupos separados por espaço: `.cc-separator` ficou transparente (antes, linha).
- Cabeçalho uniforme: notificações, bateria e ajustes são botões "fantasma",
  com fundo só ao passar o mouse, focar ou pressionar.
- Setas de paginação mais leves (`.cc-pager-arrow`): sem fundo, menor preenchimento.
- Anel de foco do teclado mais visível: 2 px a 75% (antes 1 px a 60%).
- Impressoras: "Requer atenção" virou um rótulo próprio em negrito, na cor normal
  do texto (os demais são esmaecidos), junto ao ícone de erro do tema. O nome
  acessível continua com o resumo completo. `PrintersService.jobsSummary`.
- **Ícones dos blocos: só o ícone por padrão.** O círculo preenchido dentro do bloco
  parecia um botão dentro de outro botão. Agora o ícone fica sozinho (22 px, tamanho que os temas desenham nativamente; no Papirus o desenho de 24 px tem mais margem e sai menor): na cor
  do texto do tema quando desligado e na cor de destaque quando ligado; o fundo do
  bloco continua mudando. Nova preferência em Geral → Aparência, "Ícones dos blocos":
  "Somente o ícone" (padrão) ou "Ícone em um círculo" (o visual anterior, 16 px).
  `UIStyle.plainTileIcons`/`paintTileIcon`; pseudo-classe `:circle-icons` na raiz.
- Botão de mudo ativo (volume ou microfone) com fundo mais forte (0.20): o Papirus
  desenha os ícones de mudo a 35%, e com o fundo fraco o botão parecia desativado.
- Rodapé: "Energia" → "Desligar…" (abre o diálogo de desligar; evitava confusão
  com a página Energia e o Modo de energia).
- Documentado no código: níveis em colunas verticais quando há vários e na
  horizontal quando há um só é intencional.

---

# Em desenvolvimento — UX (parte 2: mensagens e retorno)

- O bloco Modo de energia diz para onde vai: "Equilibrado. Mudar para Economia de
  energia" (antes: "Restaurar modo de energia selecionado"). `PowerModeService`
  expõe `toggleTarget`/`toggleTargetName`; `toggle()` usa o mesmo destino.
- pt-BR: "Usar modo de energia balanceado" removido com a string antiga.
- Revisados sem mudanças: faixa de erro (aparece em qualquer página, texto
  acionável, botão de fechar), mapeamento de erros para frases sem jargão,
  estados "Alterando…", "Conectando…" e "Atualizando…".

---

# Em desenvolvimento — UX (parte 1: teclado e foco)

Auditado no Cinnamon real com teclas de verdade (`verification/visual-audit/cc_keys.py`:
teclado virtual do Clutter que só digita com o menu aberto e o foco dentro dele).

Conferido e correto: ordem de Tab na página inicial e em 8 páginas de detalhe (sem
foco em itens ocultos, sem escapar do menu); Enter abre a página com foco em
"Voltar"; Esc volta e devolve o foco ao controle de origem; segundo Esc fecha; o
menu sempre reabre na página inicial; Não perturbe responde em menos de 60 ms.

Corrigido:
- **Foco perdido ao desativar o controle focado.** Ao chegar na última página dos
  blocos, a seta "próxima" ficava desativada e o foco caía na raiz: o Tab seguinte
  recomeçava no topo. `enable(actor, false)` agora passa o foco ao próximo controle
  (ou ao anterior no fim). Com o mouse nada muda: o foco de clique já volta à raiz.
- **Foco perdido ao escolher um modo de energia (ou outra linha) pelo teclado.**
  Durante a troca todas as linhas ficam ocupadas e a lista estacionava o foco no
  próprio contêiner, sem devolvê-lo. A `KeyedList` lembra a linha e devolve o foco
  a ela, ou à vizinha mais próxima, assim que houver uma focável; uma linha que
  some passa o foco à vizinha, e uma que vira informativa, ao seu botão de ação.
- Linhas selecionadas expõem `Atk.StateType.SELECTED` a leitores de tela.

---

# Em desenvolvimento — auditoria visual (parte 4)

- Linhas indisponíveis (cabo desconectado, dispositivo Bluetooth sem ação) perdiam
  o fundo de cartão: `.cc-selectable-row:insensitive` era transparente. Agora têm
  um cartão discreto (0.06), alinhado às linhas de Wi-Fi.
- pt-BR: modo de energia "Balanced" traduzido como "Equilibrado" (era "Balanceado"),
  como no GNOME.

---

# Em desenvolvimento — auditoria visual (parte 3: níveis)

- **Volume no mudo.** O controle deslizante mantém a posição, mas o preenchimento
  passa da cor de destaque para cinza neutro, e a porcentagem fica esmaecida.
  Antes, a barra azul a 41% parecia som tocando. Pseudo-classe `:muted` no
  controle para temas que queiram estilizar.
- **Legenda do dispositivo.** A largura livre no seletor é medida (preenchimento,
  espaçamento e seta) em vez da reserva fixa de 36 px: "Digital Microphone" ganha
  5 px. O nome completo continua na dica. A medida entra na chave de cache do
  `fit()`, para recalcular quando o tema chega depois da primeira medição.
- **"Salto de 4 px" e y fracionário: não existem na tela.** Os 478 px (e o
  x/y deslocado em 2 px) eram leituras de `width`/`x` antes da alocação, que
  devolvem o tamanho preferido com as margens de 2 px do tema. Em todos os
  quadros pintados (abertura e troca de páginas) a alocação ficou em 474 px na
  mesma posição.

---

# Em desenvolvimento — auditoria visual (parte 2: temas)

Testado trocando o tema do Cinnamon em sequência: Mint-Y, Mint-L, Mint-Y-Dark-Aqua,
ZorinBlue-Cinnamon-Light, Mint-X e de volta ao `cinnamon`, com capturas de antes e
depois (já descartadas; mostravam a rede Wi-Fi do computador de teste).

- **Cores herdadas do tema anterior.** O `changed` do ThemeContext e o `theme-set`
  chegam antes de os widgets receberem a nova folha de estilo; a leitura pegava o
  nó de tema antigo e marcava o tema como aplicado. Resultado: legendas quase
  brancas em tema claro (ou escuras em tema escuro) até reiniciar o Cinnamon.
  Agora o `style-changed` do próprio `root` dispara uma nova leitura quando a
  cor do texto realmente muda (abrir o menu ou trocar pseudo-classes não relê).
- **Mint-X sem trilha nos controles deslizantes.** O tema não define `.slider`
  (só o antigo `.popup-slider-menu-item`). Sem cores de controle deslizante no
  tema, a pseudo-classe `slider-fallback` aplica uma trilha neutra; o preenchimento
  usa a cor de destaque personalizada. A leitura é feita sem a reserva, para não
  oscilar.

---

# Em desenvolvimento — auditoria visual (parte 1)

Conferida no Cinnamon 6.6.9 com ZorinBlue-Dark e Papirus-Dark, com capturas de antes e
depois (já descartadas; mostravam a rede Wi-Fi do computador de teste).

- Botões de ícone desativados ficam esmaecidos (`DISABLED_OPACITY`): antes só o
  fundo sumia e o ícone continuava com contraste total, então a lixeira sem
  notificações e a seta "anterior" na primeira página pareciam clicáveis.
  Ícones decorativos (como o sol do brilho) mantêm o contraste.
- Atualizar em Ethernet e Bluetooth fica no cabeçalho da seção ("Interfaces",
  "Dispositivos pareados"), como em Wi-Fi, Impressoras e Monitores, e não numa
  linha solta acima dos links de configurações.
- Energia: com uma só bateria, a linha agregada do UPower e a bateria física
  apareciam duplicadas com os mesmos dados. Agora aparece uma linha "Bateria do
  sistema" com o modelo no detalhe; o limite de carga continua nela. Com duas
  ou mais baterias, o resumo e cada bateria continuam listados.
- Ferramenta: `verification/visual-audit/cc_session.py` instala na sessão (com
  backup verificado), recarrega o applet e captura páginas do popup.

---

# Em desenvolvimento — auditoria de serviços

- **Modo avião persiste após reiniciar o Cinnamon ou entrar de novo.** Antes, o
  estado ficava só na memória: com o modo ligado, a rede continuava desligada,
  mas o cartão voltava a mostrar "Desligado" e não havia como restaurar o estado
  anterior. Agora o que deve ser restaurado (rede, Wi-Fi, caminhos dos adaptadores
  Bluetooth) fica em `~/.local/state/control-center@cinnamon-dev-state.json`. Ao
  iniciar, o modo é retomado só se a rede ainda estiver desligada; se o usuário já
  religou tudo, o registro é descartado.
- O atalho de perfil de energia lembra o último perfil diferente de Equilibrado
  entre reinícios.
- DDC/CI: depois da primeira detecção, abrir o popup relê só o brilho (`getvcp`);
  `ddcutil detect` (varredura de todos os barramentos I²C) roda só ao iniciar, ao
  mudar os monitores ou no botão Atualizar. Sem monitores DDC/CI, não há nova
  varredura a cada abertura.
- CUPS: eventos de impressão não iniciam o auxiliar Python quando nenhuma instância
  mostra Impressoras, e rajadas de eventos geram no máximo uma leitura a cada 2 s.
- Testes: `tests/service-persistence.test.cjs`; no harness, o relógio monotônico
  acompanha o tempo virtual.

---

# Em desenvolvimento — organização do projeto

Sem mudança de comportamento: o JavaScript gerado contém as mesmas instruções
da alpha.120, agora distribuídas em mais arquivos.

- Dividir `ControlCenterView` (2.137 linhas) em camadas por herança, em
  `src/ui/view/`: estado (campos), layout, página inicial, detalhes e montagem.
  O construtor de `src/ui/control-center.ts` virou um roteiro de chamadas
  `buildHeader()`, `buildHome()`, `buildLevels()` etc.
- Dividir `NetworkService` (1.152 linhas) em `src/services/network/`: estado,
  links do modo avião e modelos de linhas; cliente, varredura e ativação
  continuam em `src/services/network.ts`.
- Dividir `src/ui/widgets.ts` em `src/ui/widgets/` (base, botões, níveis, listas).
- Mover as evidências `build/verification-*` para `verification/`, deixando
  `build/` só com arquivos gerados; links da documentação atualizados.
- Reescrever o README (visão geral, instalação, desenvolvimento) e arquivar
  as notas antigas em `docs/history/README-release-notes.md`.
- Acrescentar `docs/README.md` com o índice da documentação.
- O teste de credenciais de rede verifica todos os arquivos de rede.

---

# 0.1.0-alpha.120 — abertura mais leve

- Reaproveitar a preparação do menu entre aberturas.
- Agrupar atualizações de estado que já estão refletidas nos controles.

---

# 0.1.0-alpha.119 — volta à origem e Ethernet

- Ao voltar, recuperar a página, a rolagem e o foco de origem.
- Ethernet abre a lista de interfaces para controlar cada conexão.
- Volume, microfone e brilho aparecem na vertical abaixo dos atalhos.

---

# 0.1.0-alpha.118

- Sem notas registradas.

---

# 0.1.0-alpha.117 — redes virtuais e modo avião

- Manter as conexões virtuais suspensas ao sair do modo avião ligando apenas
  o Wi-Fi; a saída completa restaura as conexões anteriores.
- O bloqueio é temporário e preserva a configuração dos perfis de rede.

---

# 0.1.0-alpha.116 — cartão Redes virtuais

- Cartão **Redes virtuais** para bridges, VLANs e túneis ativos no
  NetworkManager, com lista informativa e acesso às configurações de rede.
- Visibilidade e posição configuráveis na página **Atalhos** das preferências.

---

# 0.1.0-alpha.115 — abertura e botões compactos

- Preparar o estado em cache uma vez na abertura. Executar leituras auxiliares
  depois do primeiro desenho, com cancelamento ao fechar; manter a mídia ativa.
- Reaproveitar medidas Pango dos cartões enquanto texto, largura, fonte, escala
  e vínculo com o stage permanecerem iguais. Preservar alturas uniformes e sua
  redução quando um título deixa de ocupar duas linhas.
- Preservar o foco neutro do contêiner nativo na abertura, evitando uma segunda
  transferência; manter Tab/Escape e limpeza do foco dos botões por ponteiro.
- Respeitar o cache de 15 segundos da fila ao reabrir a página inicial; entrada
  na lista, botão Atualizar e eventos do CUPS continuam solicitando nova leitura.
- Usar superfícies circulares nos ícones do rodapé, mantendo rótulos e área
  clicável; hover, pressionamento e foco ficam no círculo. Neutralizar o fundo
  externo também diante das regras antigas do tema Zorin.
- Padronizar fonte, altura e espaços de Abrir e ações anunciadas pelos aplicativos.
  A largura acompanha o texto e fica limitada ao cartão.
- Relatório: docs/audits/OPENING-PERFORMANCE.md.

---

# 0.1.0-alpha.114 — dicas de botões e foco nas notificações

- Exibir dicas nativas nos botões de ícone, Mudo/Desmutar e ações compactas de
  dispositivos. A dica acompanha o nome acessível atual e respeita o monitor.
- Transferir o foco antes de ocultar Mostrar mais/Abrir ou desabilitar uma ação
  de notificação, incluindo a limpeza enquanto todos os avisos estão pendentes.
- Atualizar títulos e ícones das ações anunciadas pelo aplicativo sem recriar
  seus botões nem perder o foco do teclado.
- Medir a largura do contador do sino, incluindo 99+ e mudanças de fonte, para
  impedir que dois dígitos sejam substituídos por reticências.
- Alinhar Abrir à esquerda e Fechar no topo das notificações com os setters de
  Clutter; remover a redução de fonte duplicada no texto de Abrir.
- Acrescentar seis regressões; manter as configurações e traduções existentes.
- Relatório: docs/audits/UI-POLISH.md.

---

# 0.1.0-alpha.113 — números próximos dos ícones no painel

- Reduzir de 6 para 3 px a distância entre bateria/notificações e seus números,
  preservando 6 px entre indicadores diferentes, também no eixo vertical.
- Usar somente espaçamentos positivos; conferir os dois pares no painel real
  e os modos agrupado/compacto. Preferências preservadas.

---

# 0.1.0-alpha.112 — indicador de notificações no painel

- Exibir sino e contador somente quando houver avisos retidos pelo Cinnamon;
  limitar a legenda a 99+, mantendo o total completo no tooltip traduzido.
- Compartilhar o indicador com o Não perturbe, respeitando as duas opções
  independentes e evitando ícones duplicados.
- No modo compacto, substituir temporariamente o ícone da central; restaurá-lo
  quando o histórico esvaziar. Preservar ordem, tema, tamanho e orientação.
- Reaproveitar o serviço existente, sem novas consultas periódicas ou dependências.
- Quatro novos cenários e duas regressões ampliadas; painel agrupado/compacto e
  página de notificações conferidos no Cinnamon real. Relatório:
  docs/audits/NOTIFICATION-PANEL.md.

---

# 0.1.0-alpha.111 — configuração e hierarquia de notificações

- Acrescentar Central de notificações em Mais controles → Controles adicionais,
  ativada por padrão e independente do Não perturbe.
- Ocultar sino e histórico quando desativada; liberar sinais e ações pendentes
  da integração após a última instância habilitada, sem dispensar avisos nativos.
- Destacar título/mensagem e reunir aplicativo e data/hora no rodapé; manter
  ações explícitas somente quando disponíveis no serviço.
- Traduzir a configuração em português e espanhol; manter o catálogo em inglês.
- Quatro novos cenários de regressão; configuração validada na sessão real.
  Capturas desta rodada inválidas: conferência visual permanece pendente.
  Relatório: docs/audits/NOTIFICATION-PREFERENCE-TEXT.md.

---

# 0.1.0-alpha.110 — data/hora e ordem do cabeçalho

- Mostrar data e hora completas, alinhadas à direita no rodapé de cada aviso.
- Posicionar Abrir à esquerda e manter o texto passivo.
- Ordenar notificações | bateria disponível | ajustes do applet.
- Validar em 320/430 px e sem bateria, com preferências preservadas.
  Relatório: docs/audits/NOTIFICATION-DATETIME-HEADER.md.

---

# 0.1.0-alpha.109 — notificações integradas e texto passivo

- Usar sino simbólico do Cinnamon e contador discreto.
- Integrar histórico à subpágina e ao scroll existentes; remover o menu filho.
- Preservar avisos ao clicar no texto; disponibilizar abertura explícita somente
  quando o backend anuncia capacidade. Posicionar horário abaixo da mensagem.
- Atualizar e medir o histórico somente por alterações relevantes; proteger
  callbacks contra registros e botões nativos descartados.
- Vinte cenários, trinta aberturas nativas, teclado e três larguras aprovados.
  Preferências preservadas e janela final sem erros JS/críticos. A travada
  intermitente não foi reproduzida e não há prova de redução global de CPU.
- Relatório e identificação de avisos dos roteiros:
  docs/audits/NOTIFICATION-CENTER-FIXES.md.

---

# 0.1.0-alpha.108 — central de notificações

- Sino no cabeçalho com contador do histórico e indicador de importância.
- Cartão flutuante como menu filho nativo: um único grab, limites do monitor,
  rolagem interna, foco por teclado/mouse e retorno ao acionador.
- Ler avisos e executar suas ações pelos objetos do Cinnamon, sem mover seus
  atores nem substituir o daemon. Sincronizar dispensa e limpeza com o applet nativo.
- Reunir histórico, Não perturbe e configurações; a seta do atalho abre o mesmo cartão.
- Manter o histórico da sessão entre recargas, sem gravar conteúdo no disco;
  ignorar avisos transitórios e renderizar vinte registros inicialmente.
- Aguardar transições do banner antes de executar ações; encerrar sinais e
  temporizadores ao remover a última instância. Contar em segundo plano sem ler atores.
- Dez mensagens novas, incluindo plural, em en/pt_BR/pt/es; quinze cenários
  novos de regressão. Relatório: docs/audits/NOTIFICATION-CENTER.md.

---

# 0.1.0-alpha.107 — dispositivos removíveis e notificações

- Executar GIO/GTK fora do compositor, com revalidação do dispositivo e
  cancelamento/limpeza do processo auxiliar; preservar autenticação nativa.
- Aguardar a confirmação nativa de ejeção/parada, sem interpretar o simples
  desaparecimento da montagem como sucesso. Proteger raiz e alvos ambíguos.
- Notificar andamento, conclusão, falha, cancelamento e interrupção; confirmar
  segurança somente para remoção integral do drive. Corrigir a assinatura de
  atualização do aviso e testar o texto visível, inclusive após expirar o banner.
- Alinhar tooltips aos seletores e a pixels inteiros, preservando tema e hover.
- Liberar o popup antes de conexão Bluetooth que possa pedir autenticação.
- Traduzir doze mensagens em en/pt_BR/pt/es; 48 verificações instaladas.
- Doze cenários JS e onze Python novos; sete cenários nativos, seis capturas
  de tooltip e teste de reapresentação do aviso aprovados. Relatório:
  docs/audits/REMOVABLE-DEVICES-SAFETY.md.

---

# 0.1.0-alpha.106 — legendas e interação

- Truncar nomes de dispositivos no final, preservando tooltip completo.
- Exibir legenda passiva quando não há outra escolha de áudio/brilho, com
  altura alinhada e identificação do monitor integrado.
- Limpar foco após clique e iniciar Tab no topo; reconhecer eventos no
  contêiner nativo do Cinnamon e manter a navegação por teclado visível.
- Tornar o cartão Ethernet sem cabo navegável por inteiro, sem tentar conectar.
- Sete cenários novos; 56 layouts e 13 ciclos X11 aprovados. Relatório:
  docs/audits/INTERACTION-FIXES.md. Instalada com preferências preservadas.

---

# 0.1.0-alpha.105 — auditoria visual e de interação

- Distinguir repouso, hover, pressão e foco dos botões; ampliar seletores e
  limpar estados presos ao desabilitar, preservando retorno por mouse/teclado.
- Compactar adornos em cartões estreitos, medir títulos com até duas linhas e
  manter o estado visível. Preservar a aparência ampla e a fonte do tema.
- Paginar controles pela largura real dos títulos e reduzir linhas de cartões
  em telas baixas quando há player, usando os pontos existentes.
- Corrigir o mínimo do slider horizontal com texto ampliado e recuperar espaço
  de título quando a legenda não está visível.
- Preservar início/final dos nomes dos dispositivos e mostrar nome completo
  em tooltip nativo limitado à tela; liberar a largura ao sair do modo estreito.
- Recalcular scrollbar ao redimensionar, reabrir, trocar página ou tema, sem
  medir cartões destacados do palco para calcular paginação.
- Adicionar 21 cenários JS e ampliar a matriz nativa para 17 configurações,
  larguras 320–800, fontes normal/135% e temas claro/escuro.
- Correções instaladas; 188 layouts e interação X11 aprovados, com restauração
  e logs limpos. Relatório: docs/audits/VISUAL-RESPONSIVENESS.md.

---

# 0.1.0-alpha.104

- Limitar conteúdo à altura disponível, manter cabeçalho/rodapé acessíveis e
  reservar a largura real da scrollbar, sem cobrir paginação ou cortar o player.
- Cooperar com a rolagem do brilho, revelar foco em listas aninhadas e preservar
  posição ao atualizar, reiniciando-a ao navegar/reabrir.
- Medir detalhes extensos, separar ação/estado e expor descrições/seleção pelo
  ATK, inclusive em botões que também implementam Atk.Action.
- Cancelar arraste ao mudar eixo, recuperar foco de elementos removidos e
  impedir alterações acessíveis de sliders que já saíram da tela.
- Preservar tooltip nativo limitado ao monitor, exigir DDC confirmado e ignorar
  callbacks de instâncias descartadas.
- Adicionar 30 cenários JS. Validação nativa: 32 capturas, 100 ciclos/1500
  visitas, 13 sequências X11, dez checks ATK e 80 checks de contratos aprovados.
- Corrigir os roteiros responsáveis pelos críticos de tema e grabs via Eval;
  restaurar todos os métodos de teste. Janela final sem novos erros.
  Relatório: docs/audits/INTEGRATED-VALIDATION.md.

---

# 0.1.0-alpha.103

- Preservar alertas CUPS fora das linhas visíveis, normalizar accepting-jobs,
  distinguir falha de consulta de ausência de destinos e limpar metadados antigos.
- Reconhecer dispositivos portáteis antes da montagem e volumes homônimos sem
  IDs; cancelar operações na remoção sem deixar respostas antigas afetarem outra.
- Acompanhar serviços de sessão, serializar ações e respeitar helpers/opções
  nativas de bloqueio. Remover fallback que repetia o mesmo Shutdown.
- Respeitar lockdown de comandos/links, limpar avisos antigos em novas tentativas
  e impedir lançamentos de serviços descartados.
- Recuperar foco ao remover dispositivos, limpar atalhos parcialmente registrados
  e refletir capacidades/políticas nos controles de sessão e portal.
- Adicionar 30 cenários JS, 15 testes Python e verificador nativo somente leitura.
  Relatório: docs/audits/SYSTEM-SERVICES-ACTIONS.md.

---

# 0.1.0-alpha.102

- Vincular gestos de brilho ao monitor/teclado e owner observados, cancelando
  operações antigas na substituição e removendo imediatamente teclados retirados.
- Aceitar escalas int32 do teclado e não herdar níveis memorizados de outro owner.
- Invalidar DDC na mudança de topologia, identificar substituições no mesmo bus,
  aceitar zero e limpar avisos após sucesso. Ocultar controles sem suporte confirmado.
- Recuperar foco ao retirar sliders; validar porcentagens e limites individuais
  de bateria, cancelando alterações quando o dispositivo desaparece.
- Encerrar alterações de perfil quando a capacidade é retirada e restringir
  fallback aos erros exatos de API ausente.
- Adicionar 34 cenários JS, seis testes Python e verificador nativo somente leitura.
  Cobertura e limites: docs/audits/VIDEO-BRIGHTNESS-POWER.md.

---

# 0.1.0-alpha.101

- Manter o indicador do microfone no painel agrupado quando a entrada está
  mutada, usando o ícone de sensibilidade mutada e texto explícito no tooltip.
- Preservar os níveis de sensibilidade, a distinção entre volume zero e mute,
  a preferência de visibilidade e a ausência de indicador sem entrada disponível.
- Atualizar regressões de mute, recarga, níveis, modo compacto e posicionamento.

---

# 0.1.0-alpha.100

- Cancelar seek quando o player desaparece, liberando a operação imediatamente
  e descartando respostas antigas. Não invalidar GetAll por Volume/LoopStatus.
- Identificar portas de som/microfone que compartilham um stream e acompanhar
  stream-changed. Evitar consultas/seleção Cvc com porta transitoriamente inválida.
- Limpar erros após operações aceitas e restaurar o volume local se push_volume
  falhar. Expor dispositivos somente com o mixer pronto.
- Vincular volume/mute ao stream e à porta observados pela interface, impedindo
  que um gesto antigo altere outro destino após hotplug ou mudança de default.
- Encerrar arrastes ao fechar, navegar, ocultar ou trocar o alvo do controle;
  liberar grab/sinais e permitir sincronização normal na reabertura.
- Recuperar foco ao desaparecer o player; corrigir unidades Pango/CSS em escala
  elevada e distinguir som/microfone nos nomes acessíveis de mute.
- Adicionar 30 cenários JS, cinco testes Python, verificador nativo somente leitura
  e evidências nativas de MPRIS, interação e layout. Relatório: docs/audits/MEDIA-AUDIO.md.

---

# 0.1.0-alpha.99

- Usar explicitamente o caminho D-Bus de NM.Object para dispositivos: o método
  homônimo de NM.Device devolve o ID_PATH físico. Corrigir scans, identificação,
  Autoconnect, recuperação e encaminhamento de redes corporativas.
- Aplicar o aviso global de conectividade somente ao cartão da interface primária;
  Ethernet desconectado não herda portal/ícone do Wi-Fi.
- Compartilhar capacidade do modo avião entre serviço e interface, sem oferecer
  uma entrada impossível quando o Bluetooth ligado não pode ser desligado.
- Cancelar operações e respostas antigas após troca do NetworkManager/BlueZ/Blueman;
  vincular snapshots à instância do serviço e aos adaptadores originais.
- Reconhecer as interfaces antiga e específica de potência do Blueman, validando
  respostas tipadas e permitindo fallback somente em ausência do contrato.
- Remover periféricos órfãos e liberar operações de dispositivos bloqueados.
- Acrescentar 24 cenários JavaScript, verificador nativo somente leitura e cinco
  testes offline desse verificador. Registrar cobertura e limites do bloco 1 em
  docs/audits/NETWORK-CONNECTIVITY.md.

---

# 0.1.0-alpha.98

- Distinguir recursos diferentes mesmo quando o player reutiliza mpris:trackid,
  usando também xesam:url na identidade e preservando-a em atualizações parciais.
- Manter a capa já confirmada quando a mesma mídia omite temporariamente o
  atributo; remover na mudança de identidade ou na remoção explícita do campo.
- Reconciliar propriedades por GetAll, com debounce, um retry e descarte de
  respostas antigas, em eventos relevantes e na abertura da central. Somente
  valores anunciados e tipados são aplicados, sem polling ou iniciar players.
- Não reconsultar a posição quando as propriedades permanecem iguais; preservar
  o relógio já sincronizado em releituras de capacidades.
- Unificar as permissões dos botões entre interface e serviço. Enviar Play ou
  Pause de acordo com o estado e a capacidade, com destino no proprietário único.
- Cancelar o controle pendente ao perder seu player, sem aplicar respostas
  antigas a uma nova instância. Recuperar também players cujo cache ficou parado.
- Exibir os relógios completos, evitando reticências por uma largura antiga
  após a duração mudar na troca de faixa.
- Incluir regressões e verificação nativa com troca automática em segundo plano.

---

# 0.1.0-alpha.97

- Incluir job-id na consulta IPP: sem esse atributo o pycups descarta os
  trabalhos retornados, produzindo uma fila vazia indevidamente.
- Ler motivos e mensagens de trabalhos/impressoras; normalizar motivos
  unitários e listas, traduzir falhas de certificado e preservar códigos de
  avisos desconhecidos. Distinguir progresso normal de situações de atenção.
- Usar a indicação CUPS_PRINTER_REJECTING em printer-type quando o pycups
  omite printer-is-accepting-jobs, sem consultas adicionais por impressora.
- Ampliar o caminho lpstat com mensagens, alertas e aceitação de trabalhos;
  ausência de impressora padrão não impede ler o restante do estado.
- Mostrar avisos no resumo e no painel, inclusive com fila vazia. Mostrar o
  estado real do trabalho também no texto da linha interativa da fila.
- Identificar trabalhos sem título como “Trabalho de impressão #…” e evitar
  repetir o mesmo estado no detalhe. Reservar a altura das descrições com
  quebra pela medida do Pango, evitando cortes em cartões estreitos.
- Mover o refresh da fila para o cabeçalho da lista, usando o mesmo componente
  e estilo do Wi-Fi. Manter o encaminhamento ao gerenciador nativo abaixo.
- Reconsultar ao abrir a central/página, agrupar pedidos durante consultas e
  preservar a última fila conhecida em falhas, identificando-a como antiga.
- Evitar consultas na abertura quando o módulo está oculto; desabilitar o
  acesso à lista completa quando não há gerenciador de impressoras instalado.
- Atualizar traduções e testes; nenhuma instalação de dependências nem
  alteração de impressoras ou trabalhos de impressão.

---

# 0.1.0-alpha.96

- Restaurar a largura do título e do artista da alpha.94, removendo o recuo
  ligado à coluna da duração introduzido na alpha.95.
- Retirar os observadores e a exposição de medidas usados apenas por esse
  recuo; duração e visibilidade da barra não alteram o espaço do texto.
- Manter cartão compacto, título estático em até duas linhas com reticências,
  capa original proporcional e moldura quadrada opcional.

---

# 0.1.0-alpha.95

- Alinhar o limite direito de título e artista ao fim da barra de reprodução,
  reservando a coluna da duração pelo tamanho nativo do relógio e seu intervalo.
- Usar margem nativa em pixels físicos; atualizar o recuo quando duração ou
  visibilidade da barra mudarem e nas releituras do tema/layout. Sem barra,
  retirar o recuo para aproveitar a largura disponível.
- Ajustar a medição do título ao novo espaço, mantendo duas linhas/reticências
  e convertendo larguras fracionárias em pixels inteiros para o Pango.
- Manter altura do cartão, modos de capa e aparência do tema existentes.

---

# 0.1.0-alpha.94

- Restaurar como padrão o layout sem moldura da alpha.92, com capa inteira,
  proporção preservada e área máxima de 88 × 64px, sem aumentar o cartão.
- Acrescentar “Moldura quadrada para a capa da mídia” em Geral → Aparência,
  desativada por padrão. Quando ativa, mantém a moldura de 64 × 64px da
  alpha.93 e a imagem inteira na área interna de 56 × 56px.
- Aplicar alterações da preferência à capa atual, sem depender de mudança da
  mídia/URL. Liberar a textura anterior e descartar respostas de outro modo.
- Manter solicitações de imagem em 88px de largura e altura natural nos dois
  modos, evitando solicitações incompatíveis ao cache nativo em trocas rápidas.
- Incluir descrição e tooltip em inglês, português e espanhol; português
  genérico continua usando o catálogo brasileiro existente.

---

# 0.1.0-alpha.93

- Mostrar a capa em moldura quadrada de 64 × 64px, raio de 8px e margem
  interna de 4px; preencher os espaços restantes com fundo neutro do cartão.
- Manter a imagem inteira dentro da área de 56 × 56px, centralizada e com
  proporção preservada. Arredondar a moldura, preservando os cantos da imagem.
- Conservar carregamento assíncrono nativo, placeholder, proteção contra
  respostas antigas e descarte de sinais/texturas. Nenhuma alteração nos
  arquivos de imagem ou nos serviços de mídia.
- Manter a altura de 175px e liberar 24px adicionais para título e artista.

---

# 0.1.0-alpha.92

- Compactar o player: capa de 88 × 64px e intervalo lateral de 12px;
  cartão nativo passa de 208 para 175px de altura, com a mesma largura alinhada.
- Substituir o título animado por St.Label com quebra em palavras/caracteres,
  até duas linhas e reticências. Reservar a altura a partir da fonte do tema,
  mantendo títulos curtos em uma linha. Remover a classe e os observadores
  usados exclusivamente pela animação anterior.
- Colocar tempo decorrido e duração nas laterais da barra de reprodução,
  mantendo slider nativo e suas proteções durante buscas e trocas de mídia.
- Aumentar o espaço entre anterior/play-pause/próxima de 8 para 24px,
  com o conjunto centralizado no cartão.

---

# 0.1.0-alpha.91

- Reorganizar o player em cabeçalho com aplicativo e fechar, capa à esquerda,
  título/artista à direita, barra com relógios separados abaixo e transporte
  centralizado no rodapé. Remover o fechamento sobreposto e suas compensações.
- Transferir a identificação já anunciada pelo MPRIS para o cabeçalho; usar o
  título genérico “Media player” quando não houver identificação disponível.
- Reduzir a altura sem capa ou duração anunciada; manter proporção da imagem,
  slider nativo, tema, foco e proteção contra tempos transitórios de reprodução.
- Preservar as ações existentes e sua habilitação por capacidades do serviço.
  Nenhum indicador de transmissão, favorito ou comando extra foi acrescentado.

---

# 0.1.0-alpha.90

- Simplificar a linha do tempo: nota musical, barra, tempo decorrido / total
  e ícone do aplicativo na mesma linha, sem relógios soltos abaixo da barra.
- Remover espaços e regras de distribuição dos relógios ligados à largura
  da capa; manter a largura mínima local do slider para evitar recortes.
- Preservar controles, acessibilidade, relógio local e proteção das trocas
  de faixa; nenhum ajuste nas APIs ou comandos do serviço de mídia.

---

# 0.1.0-alpha.89

- Organizar a linha do tempo em barra e relógios, com margem comum para título,
  artista e tempo decorrido; centralizar o transporte no mesmo eixo da barra.
- Reutilizar as duas colunas do corpo do player: barra na coluna de texto,
  duração e aplicativo na coluna da capa. Sem capa lateral, usar a largura toda.
- Permitir que o slider de mídia encolha, retirando a largura mínima de 15em
  herdada do tema. Corrigir recorte da capa no cartão compacto de 320px.
- Verificar os limites completos de capa, fonte e demais elementos em seis
  larguras nativas, além de dois cenários de mídia sem imagem anunciada.

---

# 0.1.0-alpha.88

- Ajustar trilhas verticais para 9px e puxadores para raio 9px (diâmetro 18px),
  mantendo altura, área de interação e aparência dos sliders horizontais.
- Reservar o mesmo espaço para tempo decorrido e duração no player, com ambos
  centralizados e alinhados à barra. Manter a divisão sob a capa e o tamanho
  natural dos espaços quando não houver capa lateral ou a largura for reduzida.

---

# 0.1.0-alpha.87

- Descobrir brilho DDC na inicialização e nas mudanças de telas, sem consulta
  periódica. Reutilizar monitores confirmados durante a releitura, retirando a
  capacidade se a leitura falhar; o seletor não desaparece durante a atualização.
- Equilibrar os sliders verticais: puxador com raio de 7px e trilha de 7px,
  preservando área de interação, altura e controles horizontais.
- Identificar a faixa pelo ID MPRIS válido e usar título/artista como alternativa;
  ajustes de metadados da mesma faixa não descartam posição e duração confirmadas.
- Agrupar estados transitórios de parada/metadados incompletos por até 400ms.
  Não aceitar saltos nem respostas antigas de posição durante essa transição.
- Preservar o espaço da linha do tempo durante a leitura da nova posição;
  usar tempos pendentes e controle temporariamente indisponível, sem reaproveitar
  duração/posição de outra faixa. Retirar capacidades ausentes após estabilização.
- Reservar a área da capa com um ícone do tema enquanto a imagem anunciada carrega;
  descartar cargas antigas e preservar proporções, sem recolher e expandir o player.
- Dividir a largura sob a capa igualmente entre duração e ícone do aplicativo,
  centralizados em suas metades; manter a barra alinhada ao início da capa.

---

# 0.1.0-alpha.86

- Afinar a trilha vertical de 12px para os mesmos 7px dos controles horizontais,
  preservando altura, área de interação, tamanho do puxador e cores do tema.
  A regra compartilhada alcança som, microfone, brilho nativo e monitores DDC.

---

# 0.1.0-alpha.85

- Usar seta à direita nos seletores de saída, microfone e monitores externos,
  indicando navegação para subpáginas em vez de expansão de uma lista.
- Remover o estado de expansão antigo desses seletores, preservando seus nomes
  acessíveis e os ícones simbólicos do tema. Nenhuma mudança de paleta ou slider.

---

# 0.1.0-alpha.84

- Restaurar o formato horizontal do controle isolado: ícone estático no título,
  dispositivo no cabeçalho à direita e porcentagem ao fim do slider.
- Recolher a linha inferior do controle isolado; reduzir a subpágina de um DDC.
- Paginar grupos que não cabem na largura, preservando pares verticais em vez
  de empilhar controles horizontais. Reaproveitar bolinhas, setas e foco da grade.
- Trocar contagem textual por bolinhas na navegação dos monitores; manter nomes
  acessíveis de página e alcançar todos os controles em larguras muito pequenas.
- Mostrar nível e ícone de sensibilidade do microfone em painel, controle e
  atalho, incluindo 0%, sem confundir o nível com a flag de mute nem alterá-la.

---

# 0.1.0-alpha.83

- Abrir o brilho DDC em subpágina quando houver controle nativo, com o mesmo
  cabeçalho de título/Voltar dos seletores de som e microfone.
- Dedicar a largura dessa subpágina aos monitores externos, sem os controles
  principais ao lado; manter até dois monitores por página e suas legendas.
- Retirar a seta de retorno isolada no rodapé; Voltar e Escape restauram a
  tela principal, com foco de teclado preservado no seletor de brilho.
- Unificar a navegação das três subpáginas; retornar aos controles disponíveis
  se o grupo de monitores desaparecer, sem comandos de brilho durante a troca.

---

# 0.1.0-alpha.82

- Reunir som e microfone em um cartão e alinhar a faixa às bordas do player
  e das demais seções, retirando o recuo adicional de 14px de cada lado.
- Paginar o brilho em pares, sem misturar o grupo nativo com monitores DDC.
  Manter acesso aos externos sob o brilho nativo e legendas por monitor.
- Retirar a rolagem horizontal da faixa. Em largura restrita, empilhar cartões
  compactos; limitar eventual rolagem vertical ao interior do cartão de brilho.
- Recolher capacidades ausentes sem reservar espaço. Um único controle usa
  disposição horizontal compacta; o seletor de áudio ocupa somente sua lista.
- Ao voltar com o mouse, mover o foco para o conteúdo e limpar hover antigo;
  ao voltar pelo teclado, restaurar foco visível ao seletor de origem.
- Preservar os serviços existentes: a API Power.Screen instalada oferece um
  nível compartilhado, sem controles independentes por tela nativa.

---

# 0.1.0-alpha.81

- Acrescentar nível e silenciamento explícito do microfone ao lado do som,
  reutilizando Cvc; mudar o nível preserva o estado silenciado da entrada.
- Integrar o acesso aos monitores externos ao rodapé do brilho nativo. Sem
  esse controle, apresentar diretamente faders DDC com legendas por modelo.
- Usar a área dos faders para listas compactas de entrada/saída, com voltar,
  foco restaurado e altura limitada; retirar a antiga expansão sob os controles.
- Usar uma faixa com rolagem horizontal para vários monitores/larguras pequenas,
  revelando o controle focado sem criar várias linhas de sliders.
- Aproximar a duração da barra e colocar o ícone do aplicativo à direita.

---

# 0.1.0-alpha.80

- Colocar o seletor abaixo do ícone de volume, com linha equivalente no brilho
  para preservar o alinhamento; reduzir largura/fundo e ampliar o eixo vertical.
- Restaurar tempo decorrido à esquerda e duração à direita, sob a capa, com
  ícone/nome do aplicativo anunciado pelo MPRIS e sua entrada desktop instalada.
- Preservar a última duração válida da mesma faixa quando omitida após seek,
  sem substituir posição confirmada por um zero sem dados temporais atuais.
- Recuperar propriedades invalidadas com a opção nativa do GIO. Faixa/dono
  novos descartam os dados anteriores; nenhum player é iniciado na descoberta.

---

# 0.1.0-alpha.79

- Agrupar tempo decorrido e duração junto da barra compacta na coluna de
  controles do player; retirar a duração isolada abaixo da capa.
- Dispor volume e brilho integrado em controles verticais na página inicial,
  com porcentagem e acesso ao silenciamento/dispositivo preservados.
- Adaptar um único controle, ausência de hardware e larguras pequenas, sem
  colunas vazias; manter menus de saída e brilho externo na largura completa.
- Reutilizar pintura, tema e ciclo de arraste do slider Cinnamon, adaptando
  apenas o eixo, as coordenadas e o teclado. Brilho por roda/teclas mantém
  passos nativos; propriedades acessíveis continuam disponíveis na plataforma.
- Mover foco antes de ocultar um controle indisponível. Manter os controles
  horizontais das páginas de detalhe e a sincronização MPRIS existente.

---

# 0.1.0-alpha.78

- Centralizar a duração abaixo da coluna da capa e encurtar a barra antes dela.
- Liberar a coluna reservada quando a capa estiver ausente/pendente ou a
  disposição passar a ser vertical em larguras pequenas.
- Preservar proporção da capa, acessibilidade, entrada e sincronização MPRIS,
  incluindo a retenção de posição válida após falhas temporárias de leitura.

---

# 0.1.0-alpha.77

- Preservar posição conhecida da mesma faixa diante de erro temporário de
  leitura ou evento Seeked inválido, evitando ocultar uma barra disponível.
- Repetir uma vez a leitura após resposta inválida, sem consultas contínuas;
  descartar a tentativa se houver atualização mais nova ou troca de faixa/dono.
- Manter ocultação inicial sem posição/duração e cancelamento nas trocas reais.

---

# 0.1.0-alpha.76

- Usar a largura inteira do cartão para a barra de tempo, abaixo das colunas
  de texto/controles e capa. Preservar proporção da imagem, ordem responsiva
  e botão de fechar sobreposto, sem reservar uma coluna vazia.

---

# 0.1.0-alpha.75

- Acrescentar posição e duração ao cartão de mídia usando somente dados MPRIS.
- Permitir navegação pelo slider nativo quando CanControl, CanSeek e a faixa
  atual forem válidos. Sem suporte de escrita, manter progresso informativo;
  sem posição/duração conhecidas, ocultar a barra.
- Sincronizar Position por leitura assíncrona e Seeked; interpolar o relógio
  conforme PlaybackStatus e Rate somente enquanto o cartão estiver visível.
- Enviar SetPosition com TrackId e destino único do player; descartar respostas
  antigas e cancelar ajustes pendentes na troca de faixa/player ou fechamento.
- Usar prévia local no arraste e uma operação ao soltar; agrupar teclado/roda.
- Preservar foco durante a operação e aplicar o último ajuste pendente após a
  resposta do player; mover o foco antes de ocultar ou desativar a barra.
- Manter nomes acessíveis com tempos, formato para mais de uma hora e erros
  de operação visíveis sem desativar os controles de reprodução existentes.

---

# 0.1.0-alpha.74

- Retirar o botão da configuração de atalhos e a explicação longa da página Monitores.
- Mostrar a combinação configurada no cabeçalho dos modos, sem nomes de teclas
  especiais de hardware. Não registrar nem alterar Super+P.
- Agrupar opções de tela única (integrada/externas) antes de estender/espelhar.
- Identificar escala, tela principal e inatividade; ordenar informações por
  principal/ativa e permitir leitura em linhas separadas sem cortar os dados.
- Não apresentar cada painel de um grupo espelhado como uma principal independente.
- Mover atualizar para o cabeçalho de telas conectadas; compartilhar o feedback
  entre estado Muffin e descoberta DDC, incluindo conclusão e erros de ambos.
- Restringir ajuda contextual às páginas que a utilizam, evitando texto herdado
  de outra página durante a navegação.

---

# 0.1.0-alpha.73

- Acrescentar Monitores ao editor e à grade, sem depender de DDC/CI.
- Ler telas físicas e estado atual pela API DisplayConfig do Muffin, de forma
  assíncrona e acompanhando mudanças de hardware/dono do serviço.
- Encaminhar modos rápidos ao MonitorManager: tela integrada, espelhar, estender
  ou telas externas, conforme hardware, enum disponível e política do compositor.
- Filtrar espelhamento sem resolução comum e não marcar layouts parciais/mistos
  como um modo que envolve todas as telas. Revalidar capacidade ao clicar.
- Mostrar o atalho real do sistema e abrir configurações de tela e a aba nativa
  de atalhos. Sem capturar Super+P, simular teclas ou criar um layout próprio.
- Preservar brilho externo e configurações existentes. Modos rápidos temporários;
  persistência e confirmação continuam no gerenciador nativo de telas.

---

# 0.1.0-alpha.72

- Integrar as alterações válidas das auditorias após corrigir oito regressões.
- Restaurar Gtk.MountOperation e liberar o popup para os diálogos nativos.
- Concluir descoberta DDC vazia e permitir nova consulta após conectar monitor.
- Preservar atores/foco em atualizações das listas e evitar reordenação sem mudança.
- Restaurar St.Align e preenchimento de bateria/capas e fallback de ícone ausente.
- Anunciar valor e estado nos nomes nativos dos sliders, inclusive durante
  interação. Usar St.GenericAccessible apenas onde a fábrica existir; remover
  atributos sem efeito e preservar o slider nativo nas versões sem essa API.
- Liberar conexões de capas substituídas e escopos de players cancelados.
- Atualizar testes de paginação para conferir pseudo classes e CSS do tema.
- Preservar correção dos ícones de bateria e os limites de capacidade dos serviços.

---

# 0.1.0-alpha.71

- Corrigir nome inexistente do ícone entre 95% e 100% em carregamento, usando
  battery-full-charging-symbolic; manter nome distinto para carga completa.
- Normalizar porcentagens não finitas antes de montar o nome do ícone.
- Cobrir 0–100%, estados 0–6, limite de carga, UPS, bateria secundária e níveis
  aproximados; conferir 29 ícones em oito temas, três tamanhos e duas escalas.
- Aplicado pacote isolado baseado na alpha.70: somente batteryIcon e versão.
  Alterações de auditoria dos demais módulos preservadas nos fontes, em revisão.

---

# 0.1.0-alpha.70

- Exigir ChargeThresholdSettingsSupported válido, com operações conhecidas, além
  de ChargeThresholdSupported para oferecer alteração de limites de carga.
- API antiga ou capacidade ausente/inválida mantém somente informações da bateria;
  botão oculto desde a abertura e bloqueio também na chamada do serviço.
- Preservar leitura de limites ativos e acompanhar mudanças/invalidações de
  capacidade. Sem probes de gravação, verificação de fabricante ou versão fixa.
- Cancelada a proposta de atualizar o UPower por orientação do usuário. Nenhuma
  dependência, pacote, driver, política ou serviço do sistema alterado.

---

# 0.1.0-alpha.69

- Retirar a ação após UPower confirmar falta de suporte, método ausente ou falha
  de gravação no driver; preservar o estado informado e mostrar indisponibilidade.
- Redetectar capacidade quando a capacidade muda ou o serviço/dispositivo é substituído, sem probes
  de escrita. Permissão negada e timeout continuam recuperáveis explicitamente.
- Testar ausência de suporte, bloqueio de nova chamada, recuperação após troca
  do daemon e separação entre falha do backend e falhas transitórias.
- Diagnóstico corrigido: no Dell investigado falta a preparação charge_types=Custom
  no UPower 1.90.9, implementada upstream no 1.90.10. Sem controlador no applet.

---

# 0.1.0-alpha.68

- Identificar a falha de gravação dos limites reportada pelo UPower, com mensagem
  traduzida sem expor caminhos internos devolvidos pelo serviço.
- Estado desativado deixa de prometer carga completa, que pode ser limitada
  por firmware ou outros gerenciadores. Mantidos UPower, leitura de confirmação e retry explícito.
- Regressão pelo botão real da interface: falha nativa, estado preservado, aviso
  específico e limpeza do erro após uma tentativa aceita em simulação.
- A falha de entrada/saída reproduzida no driver real permanece fora do applet.

---

# 0.1.0-alpha.67

- Preparar página inicial, tema e layout antes de calcular a posição e mostrar
  o popup. Abertura com opacidade por 120 ms, sem deslizamento ou escala.
- Preservar a grade durante ajustes sem mudança de colunas/controles.
- Reabertura rápida cancela o fechamento anterior e libera dimensões fixadas.
- Mantidos fechamento nativo, permissões, atalhos e consultas assíncronas existentes.

---

# 0.1.0-alpha.66

- Trocas dos ícones de atualização com saída/entrada suave de opacidade (100/150 ms),
  usando a API nativa de animação do Cinnamon. Rotação reinicia com o ícone invisível.
- Novas tentativas cancelam transições anteriores. Popup oculto ou animações
  desativadas encerram a transição e restauram a opacidade do ícone.
- Mantidos botões compactos, confirmação breve, avisos e acessibilidade.

---

# 0.1.0-alpha.65

- Após sucesso, o ícone de confirmação volta à seta de atualizar em 1,2 segundo,
  em todos os botões de atualização. Falhas mantêm o ícone de aviso.
- Atualizações de outros dados não reiniciam o prazo. Nova tentativa e destruição
  do botão cancelam o temporizador anterior, sem alterar o estado do serviço.

---

# 0.1.0-alpha.64

- Atualização de Wi-Fi, interfaces, Bluetooth, impressão e monitores somente
  com ícone e animação; removidos os rótulos visíveis de progresso/conclusão.
- Botões compactos preservam foco, nome acessível, estado ocupado, dicas nativas,
  detalhes de falha e a preferência do sistema para animações.

---

# 0.1.0-alpha.63

- Registro anterior às gravações de Autoconnect, vinculado ao dono do NM, permite
  recuperação após recarga com a rede desligada, sem ativar perfis ou rádios.
- Recuperação valida dados, confirma NetworkingEnabled pelo serviço, preserva
  registros após negação e descarta os de outro daemon. Sem repetição periódica.
- VPN/WireGuard ativos são reconhecidos e desconectáveis sem perfil salvo legível.
- GSettings respeita is_writable e writable-changed nos cartões e detalhes.
- Atalhos por xlet/monitor, conflitos informados e registro apenas quando necessário.
- Power Profiles valida GetAll, Profiles e ActiveProfile por endpoint; respostas
  antigas e falhas de autorização não selecionam outro caminho de escrita.
- CUPS aceita cliente Python sem lpstat, com descoberta de software sem consulta
  ao servidor na inicialização e preservação de consultas já pedidas pela interface.
- Falhas das APIs internas opcionais do agente e do popup não impedem a central.
- Traduções pt_BR/en/es e 21 novos casos JavaScript, além de testes Python de capacidade.

---

# 0.1.0-alpha.62

- Wi-Fi: completar segurança pelo NetworkManager e seu conhecimento do AP/adaptador,
  mantendo segredos no agente. Desconexão corporativa sem exigir perfil legível.
- Ethernet: respeitar CARRIER_DETECT, sem supor cabo ausente em hardware sem sensor.
- Modo avião: desfazer gravações parciais de Autoconnect em falha e devolver valores
  de interfaces adicionadas durante offline ao concluir a restauração completa.
- Bluetooth: fallback apenas por ausência de API; negação/timeout não liberam
  caminho alternativo. PowerState ausente não implica rfkill; restauração direta
  de rádios selecionados evita desbloqueio global.
- Unidades: diálogos Gtk.MountOperation, popup liberado e revalidação de objetos.
- Áudio/DDC: rejeitar valores não finitos; suspender ajustes durante descoberta DDC.
- Onze novas regressões e ampliação dos casos de segurança Wi-Fi.

---

# 0.1.0-alpha.61

- Rede: conectividade real, portal com encaminhamento nativo e reconhecimento de
  modem, tethering e demais interfaces, preservando controles Ethernet/Wi-Fi.
- UPower: enumeração de iluminações com alternativa legada, seleção de dispositivo,
  níveis reais, ajuste quantizado para escalas longas e correção de erro persistente.
- Bluetooth: capacidade por adaptador, ícone/carga e encaminhamento de serviços
  específicos ao Blueman sem criar gerenciador de perfis ou agente próprio.
- CUPS: consulta de leitura por helper, impressoras ociosas/padrão, estados e avisos,
  contagem integral com lista limitada e atualização por eventos agrupados.
- Fila específica encaminhada ao gerenciador instalado. Nenhum trabalho é enviado,
  cancelado ou repriorizado automaticamente.
- Traduções em português brasileiro, inglês e espanhol; regressões dos fluxos.

---

# 0.1.0-alpha.60

- Modo avião usa Enable(false) do NetworkManager para desativar todas as conexões
  controladas, incluindo Ethernet, Wi-Fi, VPN e outras interfaces, além do Bluetooth.
- Saída pelo botão restaura conexões e rádios anteriores; VPN aguarda a base.
  Saída por Wi-Fi/Ethernet ativa somente a interface escolhida.
- Autoconnect temporário dos dispositivos impede a reconexão das demais interfaces
  antes de reabrir a rede global. Perfis, prioridades e credenciais não são editados.
- Controles de interface e páginas continuam acessíveis para sair do modo avião.
  Ethernet sem rádios também oferece modo offline; loopback fica fora da restauração.
- Restauração usa confirmação real, mantém prompts de senha e trata cancelamento,
  remoção, falhas de autorização e perda do serviço sem afirmar sucesso falso.
- Quinze novas regressões, além da revisão dos testes existentes de rede e hardware.

---

# 0.1.0-alpha.59

- Slider do teclado substituído por cartão com ligar/desligar e
  seleção de níveis inteiros confirmados pelo UPower; sem percentuais arbitrários.
- Botão usa o mesmo SetBrightness da seleção de nível e restaura o último nível
  aceso confirmado, evitando divergências com o Toggle do daemon Cinnamon.
- Detecção de capacidade, validação dos limites e leitura após a gravação.
  Escalas de alta resolução oferecem passos do serviço em vez de presets.
- Visibilidade e posição do cartão configuráveis, preservando os valores anteriores.
- Tooltip padrão do Cinnamon preservado, com posição contida nos dois eixos do
  monitor e ocultação na navegação/fechamento. Só afeta esta instância.
- Testes de diferentes escalas de teclado, alterações externas, serviço ausente,
  respostas atrasadas e posicionamento do tooltip nas bordas/múltiplos monitores.

---

# 0.1.0-alpha.58

- Retorno compartilhado de progresso, conclusão e falha nos botões de atualização
  de Wi-Fi, interfaces cabeadas, Bluetooth pareado, impressoras e monitores.
- Movimento apenas durante a operação e com animações habilitadas; estado BUSY
  acessível, confirmação persistente e dica com detalhes de falha.
- Wi-Fi espera last-scan avançar antes de concluir. Pedidos simultâneos por rádio
  são agrupados; prazo, remoção e desligamento liberam observadores próprios.
- Atualização por eventos mantida, sem varredura periódica adicional. Abertura
  evita repetir buscas recentes já concluídas pelo NetworkManager, usando seu
  relógio CLOCK_BOOTTIME. APIs antigas indicam apenas “Busca solicitada”.
- Detecção DDC aguarda também as leituras dos monitores; novo refresh durante
  gravação de brilho informa que é necessário aguardar. Nenhuma gravação é feita
  por uma consulta de atualização.
- Correções das alpha.55–57 preservadas, inclusive energia e seleção de perfis.

---

# 0.1.0-alpha.57

- Reconciliação do brilho após gravações; passos nativos para roda/setas e proteção
  contra respostas do daemon anterior. Iluminação do teclado opcional, com nível zero.
- Página Energia com autonomia/carga estimadas, baterias individuais, nobreak,
  periféricos e níveis aproximados; leitura por eventos de conexão/remoção do UPower.
- Estados de carga limitada e espera de descarga, ícone compatível com temas Mint,
  descrições acessíveis e tooltip com estimativa da bateria principal.
- Perfis com descrições, limitações de desempenho e solicitações por aplicativos,
  nas APIs moderna e legada do power-profiles-daemon.
- Limite de carga por bateria que declara suporte, com ação explícita, leitura de
  confirmação e tratamento de permissão/remoção. Sem políticas automáticas próprias.
- Traduções em português brasileiro, inglês e espanhol; regressões dos novos fluxos.

---

# 0.1.0-alpha.56

- Corrigida comparação inconsistente entre Ethernet e Wi-Fi, que podia deixar
  redes de sinal forte depois de redes fracas quando Ethernet estava desconectada.
- Rede conectada e tentativa em andamento mantêm prioridade; demais redes seguem
  sinal decrescente, nome e identificador estável nos empates.
- Perfil ativo vem primeiro entre os perfis da mesma rede.
- Regressões para mistura de tipos, atualização do sinal na lista e perfil ativo
  mais antigo que outro perfil salvo.

---

# 0.1.0-alpha.55

- Seleção explícita entre perfis Ethernet/Wi-Fi e reconexão pelo último uso,
  sem alterar os perfis existentes. Seleções antigas são revalidadas.
- Estados de interface não gerenciada, indisponível, sem firmware e com falha;
  ícones de ativação em andamento e avisos nativos para falhas de ativação.
- Prazo de VPN suspenso em NEED_AUTH e retomado nos estados seguintes.
- Tentativas Bluetooth independentes por dispositivo, cancelamento explícito,
  desligamento do rádio e modo avião disponíveis durante uma conexão.
- Papéis e estados acessíveis dos cartões/interruptores sincronizados;
  título da mídia respeita St.Settings.animations_enabled.

---

# 0.1.0-alpha.54

- Limpeza da navegação movida do início do fechamento para a próxima abertura,
  evitando mostrar a página principal ou recolher listas durante o fade.
- Encerramento nativo por clique externo preservado. Busca de redes, passagem de
  eventos de sliders e animação do título encerradas imediatamente ao fechar.
- Regressões com fechamento animado, 12 subpáginas, listas de áudio/brilho,
  paginação e reabertura rápida. Harness reproduz o ator ainda visível durante fade.

---

# 0.1.0-alpha.53

- Cliques rápidos de rádio/rede global preservam a última escolha, sem desativar
  seus controles. Seleção de Wi-Fi durante ligar o rádio é atendida após a resposta.
- Ethernet inicia sem aguardar o comando do Wi-Fi. Nova conexão durante desconexão
  substitui a espera anterior; callbacks antigos não desfazem o estado mais recente.
- VPN aceita cancelamento mesmo antes da resposta inicial, sem deixar conexão órfã.
- Avisos específicos para SSID ausente, falha de endereçamento e perda do link.

---

# 0.1.0-alpha.52

- Acompanhamento por interface/perfil, sem bloqueio global durante conexão ou senha.
  Cancelamento explícito e troca de rede com descarte de callbacks antigos.
- Estado conectado apenas após ACTIVATED; motivos finais de falha e cancelamento
  respeitados. Timeout suspenso em NEED_AUTH e observadores removidos ao encerrar.
- Perfis Wi-Fi protegidos com key-mgmt válido e segredos gerenciados pelo agente
  nativo. Popup cede o foco em pedidos de senha, inclusive repetidos.
- Atualizações de lista disponíveis durante conexão, sem scans simultâneos por rádio.
- Modo avião atua nos rádios sem derrubar Ethernet. Escolher manualmente Wi-Fi ou
  Ethernet sai do modo avião sem reativar os demais rádios.

---

# 0.1.0-alpha.51

- Correção do hover retido ao desativar setas nos limites da paginação. O evento
  notify::reactive limpa o hover nativo e recalcula o destaque, sem depender de leave.
- Fundo do paginador condicionado à reatividade; foco visual por teclado mantido
  na seta habilitada após a transferência. Mesmo tratamento compartilhado com dots.
- Regressões não forçam a saída do ponteiro ao desativar a seta. Harness passa a
  emitir notify::reactive como o GObject, cobrindo o caso omitido nos testes antigos.

---

# 0.1.0-alpha.50

- Distância do painel configurável em Tamanho: 0–32 px lógicos, padrão 2 px.
  Ajuste imediato, independente por instância e incluído na restauração dos tamanhos.
- Distância aplicada somente no eixo de abertura e medida na borda visível, sem
  somar novamente as margens do tema nem alterar o alinhamento ao longo do painel.
- Valor zero limita a borda visível, evitando que margens externas imponham uma
  distância mínima quando a área de trabalho termina no painel.
- Limites/valores inválidos tratados no runtime. Orçamento da lista/largura reserva
  o afastamento adicional conforme a orientação do painel. Traduções pt_BR/en/es.

---

# 0.1.0-alpha.49

- Separação visual do painel reduzida de 8 para 4 px lógicos.
- Subclasse local de AppletPopupMenu mantém a posição nativa ao longo do painel
  e ancora o outro eixo ao retângulo transformado do painel proprietário.
  Funciona com painéis flutuantes e deslocados, sem alterar protótipos globais.
- Limites da área de trabalho, orientação e espaço disponível determinam a
  posição e eventual inversão do lado de abertura. Sem dupla aplicação da escala.
- Painéis ainda fora do stage usam o posicionamento nativo. Regressões com
  quatro orientações, deslocamentos, área reservada, segundo monitor e escala.

---

# 0.1.0-alpha.48

- Âncora preservada também entre aberturas. Mudanças no conjunto de indicadores,
  inclusive com a central fechada, não mudam a referência do popup.
- Na abertura, referência limitada à área real do grupo de indicadores; grandes
  reduções ou deslocamentos não deixam a central longe do seu ponto de acionamento.
- Eventos de monitor, orientação, tamanho e inserção/reposicionamento no painel
  invalidam a âncora mesmo com o menu fechado; a próxima abertura a recalcula.
- Regressões nas quatro orientações, estados durante o fechamento e mudanças
  reais de painel/monitor antes da reabertura. Referência independente por instância.

---

# 0.1.0-alpha.47

- Âncora do popup capturada na abertura e preservada nas atualizações de estado,
  navegação, dimensões e tema. Evita que indicadores inteligentes recentralizem
  lateralmente a central ao aparecer/desaparecer.
- Mudanças reais de monitor, orientação e tamanho do painel renovam a âncora;
  nova abertura considera a posição atual da instância. Altura flexível mantida.
- Regressões nas quatro orientações, com indicadores de microfone/energia,
  reabertura e isolamento entre instâncias.

---

# 0.1.0-alpha.46

- Múltiplas instâncias habilitadas pelo Cinnamon. Preferências, paleta, widgets,
  paginação, menus e nomes de atalhos por instância.
- Serviços de sessão compartilhados, com contagem de usuários; retirar uma cópia
  não cancela operações/observação das demais. Modo avião mantém o mesmo snapshot
  para restauração dos rádios em qualquer instância.
- Propriedade da lista Wi-Fi por view impede fechar uma lista de suspender a outra.
- Migração única de UUID.json para ID.json, preservando arquivo original e destinos
  existentes. IDs nativos textuais e numéricos aceitos; IDs inválidos rejeitados.
- Monitor obtido pelo painel proprietário, sem medir atores ainda fora do stage.
  Largura da porcentagem medida após inserção, convertida à escala lógica.
- Removidas chamadas inválidas de gicon nulo ao alternar ícones do cabeçalho.
- Instruções/recusa do instalador ajustadas para preservar instâncias e preferências
  durante atualizações, sem recomendar sua remoção pelo gerenciador.

---

# 0.1.0-alpha.45

- Ícones das quatro ações de sessão aumentados de 17 para 24 px, mantendo
  centralização, nomes acessíveis e dimensionamento natural dos botões.
- Atalho de personalização usa SVG simbólico de ajustes incluído no pacote.
  Remove a seleção de ícones como configure_toolbars, cujo SVG do Papirus-Dark
  tem cor clara fixa e fica quase invisível em temas claros.
- Glyph simbólico com formas preenchidas, recoloridas nativamente pelo GTK/St;
  altura do botão do cabeçalho e alinhamento com a bateria preservados.

---

# 0.1.0-alpha.44

- Margem externa de 8 px protege a separação do painel em temas que não a fornecem.
  Classe específica do popup preservada pela API nativa de orientação.
- Dimensões disponíveis usam os preenchimentos, bordas e margens reais dos atores
  externos ao root. Substitui estimativas fixas de espaço na largura/altura.
- Mudanças de tema e conclusão dos estilos recalculam paleta, dimensões e posição.
  Eventos coalescidos; assinaturas e timers removidos no descarte.
- Atualização dos limites após mudanças de monitor, orientação e tamanho do painel.
  Listas continuam com rolagem local; altura flexível e largura por página mantidas.

---

# 0.1.0-alpha.43

- Tamanho do ícone personalizado em Geral → Cabeçalho: 16–48 px, padrão 24 px.
  Atualização imediata sem recarregar o arquivo do ícone.
- Limites de configuração repetidos no runtime; valores não finitos/inválidos
  usam 24 px. Título reserva o espaço adicional, sem mudar a largura da central.
- Modo automático permanece em 24 px; tamanho personalizado é preservado ao
  alternar entre automático e personalizado. Traduções pt_BR, en e es.

---

# 0.1.0-alpha.42

- Setas de paginação usam o mesmo tratamento de foco/hover das bolinhas. O foco
  nativo mantido após clicar não deixa o fundo destacado quando o mouse sai.
- Destaque por teclado preservado, inclusive na transferência de foco nos limites
  das páginas e ao alternar entre mouse e teclado.

---

# 0.1.0-alpha.41

- Wi-Fi mantém a conexão ativa primeiro e ordena as demais redes por intensidade
  decrescente, com desempate estável. Deduplicação conserva o AP mais forte,
  preservando o conectado. Ordenação global entre adaptadores.
- Listas de detalhes e expansões de dispositivos/monitores usam áreas locais de
  rolagem dimensionadas pelo espaço restante na tela. Não há rolagem global da home.
- Barra só quando necessária, sem alterar largura; navegação e configurações
  continuam fora da lista. Roda, arraste e revelação do foco de teclado suportados.
- Atualizações mantêm a posição; troca de página reinicia no topo. Estados e
  preferências das redes preservados durante a verificação nativa.

---

# 0.1.0-alpha.40

- Ícone de bateria calculado pela porcentagem e estado, sem priorizar o IconName
  genérico do UPower que representava 75% como cheia. Níveis em etapas de 10%.
- Estados carregando, carregada, descarregando, vazia, carga suspensa e desconhecido
  diferenciados; 100% durante carregamento não implica estado totalmente carregada.
- Bateria do cabeçalho vira botão acessível para cinnamon-settings power. Conteúdo
  centralizado; foco transferido aos ajustes se a bateria deixar de existir.
- Bateria e porcentagem do painel agrupado ficam imediatamente depois do brilho.
  Preferências de porcentagem, visibilidade e modo compacto preservadas.

---

# 0.1.0-alpha.39

- Quick controls substituído pelo ícone do menu de aplicativos no cabeçalho da
  página principal. Reconhece a personalização do menu nativo, priorizando o mesmo
  painel; mantém fallback para o ícone da distribuição ou genérico.
- Nova seção Geral → Cabeçalho com ativação de personalização, seletor de ícone
  do tema/arquivo e texto opcional. Texto vazio permite somente ícone.
- Ícone com tamanho estável, texto abreviado e páginas internas preservadas.
  Imagem inválida usa fallback; refreshes sem mudança não reconsultam o arquivo.
- Validado no Latitude 3450 com bateria e brilho reais, utilizando ~/.

---

# 0.1.0-alpha.38

- Saída fictícia automática auto_null e seu monitor não mantêm volume/microfone
  aparentando disponibilidade. Excluídos dos dispositivos selecionáveis e dos
  fluxos padrão; ações antigas não operam essa saída fictícia.
- Saída ausente oculta volume, fecha seletor e remove indicador; retorno do
  dispositivo restaura o controle. USB/HDMI/Bluetooth e roteamentos válidos mantidos.
- Regressões explícitas para configuração de luz noturna e perfis de energia
  ausentes, microfone independente e recuperação da saída de áudio.

---

# 0.1.0-alpha.37

- Ethernet deixa de aparecer sem interface cabeada; Wi-Fi e Ethernet desligados,
  bloqueados ou desconectados continuam visíveis quando seu hardware existe.
- Bluetooth limpa adaptadores/dispositivos antigos ao perder o serviço ou o último
  adaptador. Instalação do Blueman sem hardware não implica disponibilidade.
- Modo avião só aparece com rádio Wi-Fi/Bluetooth ou restauração ativa. Apenas
  Bluetooth funciona sem NetworkManager e não desliga a conexão Ethernet.
- Regressões de hardware ausente, hotplug, serviços interrompidos, módulos GI
  opcionais ausentes e preferências preservadas. Fallbacks existentes mantidos.

---

# 0.1.0-alpha.36

- Controle sozinho na página preserva a largura calculada para a coluna, sem
  esticar por toda a central. A grade mantém a segunda coluna vazia e sem interação
  quando a página contém um único controle.
- Linhas incompletas, largura da central, navegação e layout responsivo preservados.

---

# 0.1.0-alpha.35

- Indicadores agrupados acompanham imediatamente a ordem dos atalhos nas
  configurações. Bateria e porcentagem ficam primeiro; som, brilho, impressoras
  e player ficam no final, nessa ordem.
- Rede cabeada/Wi-Fi compartilham um indicador na posição do primeiro controle
  visível com hardware disponível, sem duplicação nem posição de item oculto.
- Impressoras aparece com trabalhos na fila conhecida, consultada sob demanda;
  player aparece durante reprodução. Visibilidade, estados inteligentes e modo
  compacto preservados, sem novas consultas periódicas de hardware.

---

# 0.1.0-alpha.34

- Altura flexível por padrão em todas as páginas, inclusive na principal e nas
  páginas com poucos atalhos; largura e posição horizontal preservadas.
- Altura mínima personalizada continua disponível ao desativar Altura flexível.
  O conteúdo pode expandir além do mínimo, sem rolagem nem corte de controles.
  Restaurar tamanhos padrão também reativa a altura flexível.
- Bateria por último no painel agrupado, com porcentagem dinâmica ao lado do ícone.
  Opção de porcentagem ativada por padrão em Geral → Painel; sem bateria e em modo
  compacto não há texto adicional. Medição pela fonte evita cortar os dígitos.
- Preferências e traduções en/pt_BR/es atualizadas; regressões e verificação nativa
  de altura, ordem, porcentagem e preservação dos estados da sessão.

---

# 0.1.0-alpha.33

- Páginas de detalhes usam altura natural, sem herdar a altura de referência da
  página principal. Largura e posição horizontal preservadas ao navegar e ao
  adicionar/remover itens. Texto explicativo das configurações atualizado em en/pt_BR/es.
- Indicador agregado de rede permanece visível no estado desconectado com apenas
  Ethernet, apenas Wi-Fi ou ambas. Interfaces ausentes ou ocultas não acrescentam
  ícone. Estado primário antigo não encobre desconexão ou rede global desligada.
- Perfil de energia antes da rede, mantendo a regra de ocultar balanceado e a
  ordem fixa do painel independente da personalização dos atalhos.

---

# 0.1.0-alpha.32

- Paginação distingue interação por mouse/toque de teclado. O clique não deixa
  fundo preso após a saída do ponteiro, inclusive ao recriar a faixa de sete
  bolinhas. Seleção da página e indicação de foco por teclado preservadas.
- Brilho nativo ou externo detectado precede volume no painel, com um único ícone.
- Bluetooth ligado aparece mesmo sem dispositivo conectado; conectado ganha
  ícone de conexão, e desligado desaparece mesmo com estado antigo de dispositivo.
- Desempenho e economia de energia têm indicador; balanceado/indisponível ficam
  ocultos. Modo noturno ativo recebe indicador sem mostrar o estado apenas agendado.
- Preferências de visibilidade, modo compacto e demais indicadores preservados;
  sem novos controles, configurações ou sondagem periódica de hardware.

---

# 0.1.0-alpha.31

- Player acima do volume, aproximando reprodução e controle do som. Espaçamento
  de 16 px entre texto e capa e de 4 px entre título e artista.
- Título longo desliza continuamente à esquerda durante a reprodução, com uma
  cópia acompanhando o final e pausa de 1,8 s apenas no início de cada passagem.
- Pausar a mídia devolve o texto ao começo. Retomar repete a pausa inicial;
  títulos curtos ficam estáticos e animações ocultas não continuam rodando.
- Texto medido com layout Pango independente das medidas antigas dos atores,
  recortado à sua área e sem invadir capa/controles ou aumentar a largura do popup.
- Regressões de movimento, pausa, repetição e ciclo de vida; validação nativa
  da primeira abertura, limites, espaçamentos e largura mínima de 320 px.

---

# 0.1.0-alpha.30

- Indicador de bateria ocupa a altura do cabeçalho, igualando as bordas superior
  e inferior às do botão de ajustes; ícone e porcentagem permanecem centralizados.
- Botão de ajustes preservado. Verificação no Cinnamon mediu ambos em 30 px,
  inclusive na largura mínima configurável de 320 px.

---

# 0.1.0-alpha.29

- Brilho nativo do notebook com ícone fixo de 16 px, título e superfície alinhados
  ao volume. Slider sempre visível, sem seletor fictício ou dependência de DDC/CI.
- Bateria agrupada em indicador compacto: ícone e porcentagem centralizados,
  texto sem atenuação e remoção do deslocamento vertical antigo.
- Preservados nível/carregamento do UPower, ausência do indicador em desktops e
  páginas de detalhe, ajuste nativo e limite mínimo de segurança do brilho.
- Simulação de notebook no renderer real, incluindo largura mínima e níveis de
  bateria; propriedades e preferências restauradas sem comandos de hardware.

---

# 0.1.0-alpha.28

- Todo o cabeçalho do volume abre a seleção de saída, seguindo a interação do
  brilho. Ícone superior fixo; mute e slider mantêm seus estados e ações separados.
- Divisores de impressoras/dispositivos removíveis acompanham a visibilidade dos
  controles. Ocultar ambos elimina as linhas vazias sem ocultar as ações de sessão.
- Área opcional e ações de sessão agrupadas no rodapé, preservando o espaçamento
  entre elas mesmo com uma altura de referência maior.
- Verificação nativa de área clicável, alinhamento, largura mínima, expansão das
  listas e espaçamento nas duas alturas; preferências e estados preservados.

---

# 0.1.0-alpha.27

- Cabeçalho de volume com ícone e título alinhados ao brilho; saída de áudio à
  direita, seta e textos centralizados verticalmente, mantendo o slider visível.
- Seletor e mute respondem a hover. Nomes longos preservam limites e reticências;
  margens de impressoras/dispositivos removíveis alinhadas aos controles principais.
- Preservados seleção de saída, mute/volume, expansão exclusiva com brilho e
  preferências. Verificação nativa inclui nomes longos e largura mínima de 320 px.

---

# 0.1.0-alpha.26

- Player compacto: texto e controles agrupados à esquerda, capa de até 104 × 64 px
  centralizada na área fixa de 104 × 80 px à direita. O X não desloca a capa nem
  reserva uma coluna; imagens maiores preservam a proporção e os limites da área.
- X sem fundo: apenas o ícone ganha destaque em hover e foco. Transportes mantêm
  estados visuais de hover/foco/pressão e há fallback vertical em áreas estreitas.
- X oculta temporariamente sem pausar nem alterar preferências. Player retorna
  ao retomar a reprodução ou iniciar outra faixa/reprodutor, incluindo troca de
  track ID sem mudança de título. Reabrir a central sozinho mantém a ocultação.
- Traduções en/pt_BR/es e regressões de ocultação, retorno, foco e layout.

---

# 0.1.0-alpha.25

- Capa/thumbnail MPRIS à direita do título/artista, limitada a 64 × 64 px e com
  proporção preservada. Texto centralizado verticalmente; controles abaixo.
- Carregamento assíncrono nativo de arquivos locais e URLs HTTP/HTTPS fornecidas
  pelo reprodutor. Ausência/falha devolve a largura ao texto; trocas de faixa
  descartam atores antigos e impedem imagens atrasadas de substituir a atual.
- Regressões para URLs inválidas, troca durante carregamento, proporção, remoção
  da capa e reaproveitamento da imagem em atualizações sem mudança de faixa.

---

# 0.1.0-alpha.24

- Player com título/artista acima e controles centralizados abaixo, aproveitando
  a largura do cartão para texto e aumentando seu espaço vertical.
- Reproduzir/pausar ganha área maior e destaque neutro do tema. Preservados os
  comandos MPRIS, estados habilitados, foco e largura da central.

---

# 0.1.0-alpha.23

- Largura fixa entre páginas; altura de referência com crescimento natural, sem
  rolagem vertical nem compressão dos cartões e botões de sessão.
- Seis atalhos por página por padrão, configuráveis de 1 a 12 na aba Tamanho;
  bolinhas clicáveis com seleção destacada e navegação por setas. Ordem preservada.
- Lista de saídas de áudio e níveis de brilho dos monitores se fecham mutuamente.
  Slider e botão de mudo do volume permanecem sempre visíveis para ação rápida.
- Preferências existentes preservadas, traduções en/pt_BR/es e regressões para
  crescimento, paginação, foco, botões personalizados e acordeões.

---

# 0.1.0-alpha.22

- Aba Botões personalizados para criação livre de nome, ícone do tema/imagem e
  comando de programa/script. Editor nativo permite editar, ativar, reordenar e remover.
- Execução apenas no clique, sem shell implícito, espera bloqueante ou consulta
  periódica de estado. Validação de dados, argumentos e IDs; erros genéricos sem
  registrar comandos/argumentos. Callbacks antigos revalidam o botão atual.
- Botões usam a grade existente, após os controles do sistema, sem alterar sliders,
  ações de sessão, ordem existente ou dimensões. Remoção preserva o foco do popup.
- Texto de ativação dos controles esclarece que ocultar um controle não desliga
  dispositivos nem impede outros aplicativos de usá-los.
- Sete regressões JavaScript e teste nativo GTK para o editor; traduções en/pt_BR/es.

---

# 0.1.0-alpha.21

- Popup mais largo por padrão e rodapé com botões de sessão de 64 px, antes
  49 px no tema validado; ícone e texto centralizados e mais espaço vertical.
- Aba Tamanho com largura, altura, densidade e altura mínima dos botões.
  Restauração exclusiva desses ajustes preserva demais preferências.
- Todas as páginas mantêm largura, altura e posição; área central rola sem
  comprimir o rodapé nem esticar cartões. Limites consideram monitor e escala.
- Preferências aplicadas imediatamente, com valores inválidos normalizados e
  restrições de monitor sem sobrescrever o tamanho escolhido pelo usuário.
- Quatro regressões novas e expectativas antigas de largura atualizadas;
  traduções completas em inglês, português e espanhol.

---

# 0.1.0-alpha.20

- Preferências divididas nas abas Geral, Atalhos e Mais controles, mantendo
  as mesmas chaves e valores salvos. Cor personalizada usa revelação condicional.
- Editor de atalhos substitui a tabela cortada por linhas numeradas com ícones,
  interruptores de visibilidade e setas próprias, sem seleção prévia do item.
- Foco acompanha o item movido; limites de movimento, nomes acessíveis e
  restauração apenas da ordem. Listeners acompanham mudanças externas.
- Títulos e instruções traduzidos em inglês, português e espanhol, incluindo
  os textos do layout aninhado. Regressão verifica cobertura de todas as opções.

---

# 0.1.0-alpha.19.1

- VPN opcional passa a ocupar a posição entre Bluetooth e Modo avião na ordem
  padrão e na restauração da ordem. A personalização continua disponível.
- Regressão confere a sequência completa com perfil VPN configurado e o fluxo
  sem VPN continua mantendo os oito atalhos na ordem pedida.

---

# 0.1.0-alpha.19

- Ordem padrão: Ethernet, Wi-Fi, Bluetooth, Modo avião, Modo de energia,
  Microfone, Não perturbe e Modo noturno. VPN opcional ao final.
- Preferência por instância com lista nativa do Cinnamon, botões de subir/descer
  e restauração apenas da ordem. Aplicação imediata, preservando foco e controles.
- Módulos ocultos ou indisponíveis conservam sua posição salva. IDs desconhecidos,
  duplicados ou ausentes são normalizados sem perder os atalhos conhecidos.
- Editor e instruções traduzidos em inglês, português e espanhol.
- Build exclui bytecode e caches Python gerados pelo editor de preferências.

---

# 0.1.0-alpha.18.1

- Verificação real da instalação encontrou alerta falso de áudio mesmo com
  MixerControl em READY e saída disponível. Corrigida interpretação do retorno
  de open: libcvc retorna o código zero de sucesso do PulseAudio como false.
- Mantidas as verificações de falha nas operações de volume/mute/seleção;
  abertura acompanha o sinal de estado, como no applet nativo do Cinnamon.
- Regressão atualizada para false seguido de READY, sem erro falso.

---

# 0.1.0-alpha.18

- Ethernet volta a ter ações distintas: botão principal conecta/desconecta
  interfaces cabeadas; seta abre a página sem alterar conexões.
- Controles independentes: Ethernet não usa Enable(false) nem modifica o rádio
  Wi-Fi; o botão Wi-Fi não desconecta interfaces cabeadas.
- Cliques repetidos bloqueados durante a operação; falhas preservam o estado
  real e aparecem como erro. Desligamento espera todas as interfaces ativas.
- Alinhamento das opções de energia corrigido na SelectableRow: coluna de
  texto centralizada e subtítulo vazio oculto, sem alterações globais de CSS.
- Sete novas regressões cobrem controles, independência nos dois sentidos,
  erros, múltiplas Ethernet, navegação e alinhamento dos textos.

---

# 0.1.0-alpha.17

- Páginas distintas para Ethernet e Wi-Fi; Ethernet usa ações por interface,
  sem desativar Wi-Fi pelo cartão principal. Rede global desligada oferece
  reativação explícita nas páginas, mantendo o controle do modo avião separado.
- Wi-Fi usa seu próprio ícone/sinal e inicia busca apenas na página sem fio;
  religar o rádio com essa página aberta atualiza a lista de redes.
- Modo de energia ganha seleção explícita e marcação do perfil atual. Botão
  principal alterna Balanceado/último perfil não balanceado, como referência GNOME.
- API moderna de energia com fallback antigo, confirmação por estado real,
  proteção contra concorrência, timeout e respostas de instâncias antigas.
- Strings traduzidas em en/pt_BR/es; configurações existentes preservam suas chaves.
- Leitura GJS contra power-profiles-daemon 0.30 real reconheceu três perfis e
  o perfil ativo, sem alterá-lo. Alterações de estado e layout real ainda pendentes.

---

# 0.1.0-alpha.16

- Revisão de comportamento, contratos GI/D-Bus e UI/UX, sem novas dependências.
- Rede acompanha o resultado final da ativação, revalida linhas antigas,
  bloqueia concorrência e observa perfis; Suite-B enterprise segue diálogo nativo.
- Bluetooth usa estado por adaptador, recupera fallback sem PowerManager e
  restaura snapshot de modo avião por paths. Estado continua não persistente;
  Blueman pode ligar rádios extras brevemente antes de restaurar os desligados.
- Áudio acompanha hotplug de streams, mantém dispositivos homônimos e verifica
  retornos booleanos de Cvc. Sliders acompanham o estado real após rejeição.
- Brilho ignora respostas antigas; perfis de energia e controles MPRIS seguem
  capacidades reais; ejeção usa drive/volume conforme suporte.
- Corrigidos namespace/retentativas de sessão, erros GError e subprocessos com
  status/timeout/cleanup compartilhados, tema/contraste e foco por teclado.
- Serviços construídos antes de falha de startup agora são liberados.
- Runtime, npm e metadata sincronizados; build atualiza a distribuição local.
- Validação e limites detalhados em VALIDATION.md. Não instalou/recarregou applet
  nem acionou controles reais durante a revisão.

---

# 0.1.0-alpha.15

- Base: arquivo original alpha.14 copiado como backup restauravel antes da
  primeira alteracao; checksum SHA-256 verificado.
- Alinhamento de porcentagens em Volume, brilho de notebook e DDC/CI:
  faixa Slider expande no espaco livre; coluna final de percentual reserva
  38px sem tentar calcular o tamanho da faixa em pixels.
- Cvc: selecao unica obtida da saida padrao (stream) antes do ID de UI,
  que pode estar defasado; evita duas marcacoes durante alternancia.
- SelectableRow: marcacao visivel somente para selecionados; redes Wi-Fi
  protegidas mostram cadeado, redes abertas nao exibem + ou check ficticio.
- NetworkManager: indicador de rede protegida vem dos flags de seguranca do AP,
  sem inferencia insegura baseada no nome SSID.
- Dimensoes horizontais do popup fixadas para pagina inicial e subpaginas;
  overlay scroll permanece, e a altura continua ajustada ao conteudo.
- Testes de regressao especificos e upgrade/rollback no HOME temporario
  de usuario sem privilegios. Validacao grafica do Cinnamon real pendente.

---

# 0.1.0-alpha.14

- Base integra alpha.13 preservada com SHA-256 e copia restauravel, sem mexer
  nos demais applets ou nas preferencias durante o desenvolvimento.
- St.ScrollView em modo de barra sobreposta, com estilo local mais estreito:
  evita deslocamento de todo o menu quando a lista de audio cresce.
- Lista de saidas de audio e redes Wi-Fi acionavel ao clicar na propria linha;
  sem botao lateral redundante. Itens ativos sao marcados sem falsa acao.
  A desconexao Ethernet ativa permanece deliberadamente explicita.
- Nome da saida atual consultado de Cvc e dimensionamento do titulo "Volume"
  corrigido para nao expulsar o nome do dispositivo do cabecalho.
- Porcentagem alinhada ao fim da linha, menos margem desperdicada, slider mais
  amplo com a mesma largura responsiva dos cartoes compactos.
- Brilho DDC/CI junto da area de audio/brilho, antes de Impressoras;
  monitores de mesmo modelo diferenciados por indice, controles inline mantidos.
- Mantidos TypeScript, Gettext en/pt_BR/es, servicos originais, instalador
  transacional sem sudo e interface baseada no tema Cinnamon.
- Cobertura de testes ampliada para fluxo de selecao, estado passivo, posicao
  dos monitores, largura da rolagem e nome inicial de audio. Cinnamon real
  precisa validar a renderizacao da barra e todas as operacoes.

---

# 0.1.0-alpha.13

- Base: alpha.12 preservada e verificavel, sem alteracao de UUID, configuracoes
  globais ou apets terceiros durante a instalacao.
- Cartao Modo aviao movido para a terceira posicao, na segunda linha abaixo
  de Rede; os indicadores principais continuam compactos e responsivos.
- Corrigido caminho D-Bus sensivel a maiusculas de Blueman PowerManager;
  ligar/desligar pelo cartao usa SetBluetoothStatus quando o Blueman responder.
- Recuperacao de multiplas saidas de audio Cvc no estado READY mesmo sem
  eventos iniciais de dispositivos; fallback por stream para saidas sem UI.
- Seletor de dispositivos permanece inline, so mostra cabecalho quando aberto
  com dispositivos reais, e e recolhido no fechamento do popup.
- Slider de volume reserva espaco horizontal ao percentual e preserva a cor
  ativa do tema; eliminada a selecao dupla por ID de saida desatualizado.
- Unificacao de botoes secundarios (removiveis, impressoras e monitores),
  controles DDC/CI individuais expansivos no menu principal sem subpagina,
  sem polling; controles recolhidos ao fechar popup.
- Adicionados testes de regressao para Blueman, audio com sinais perdidos,
  sequencia de cartoes, brilho de multiplos monitores e layout de volume.
- Validacao: TypeScript, build reproduzivel, 81 testes Node e 15 Python,
  upgrade/rollback isolados. Pendente teste grafico/servicos reais no LMDE 7.

---

# 0.1.0-alpha.12

- Base verificada: alpha.11; mesmo UUID, preservando tema, layout e preferências.
- Modo avião abaixo de Bluetooth, com ação rápida NetworkManager + Blueman;
  captura dos estados anteriores enquanto o applet está carregado; ações
  indisponíveis não são apresentadas como sucesso.
- VPN escondida por padrão se não houver perfis NM existentes.
- Ícones de sinal Wi-Fi por qualidade; microfone exibido no painel somente
  quando a entrada não está muda.
- Fila de impressão pendente via `lpstat` não bloqueante; configurações via
  `system-config-printer`, inclusive se a fila não estiver acessível.
- DDC/CI externo via `ddcutil` assíncrono, buses estáveis, atualização sob demanda
  e escrita com debounce por monitor, sem chamada na inicialização.
- Mídias removíveis conectadas, inclusive ainda não montadas; GIO mount/eject/unmount
  e filtragem de unidades internas.
- MPRIS2 observa D-Bus por evento: mídia, play/pause, anterior/próxima somente
  quando player ativo, sem captura de dados pela rede.
- Novas preferências opcionais; catálogos en/pt_BR/es completos e documentação
  atualizada. Testes com mocks não comprovam integração real em Cinnamon.

---

# 0.1.0-alpha.11

- Ações rápidas distintas de navegação nos cartões Rede e Bluetooth;
  `org.freedesktop.NetworkManager.Enable(bool)` no primeiro, com o estado
  global da conectividade gerenciada; preserva seleção automática de rota.
- Blueman PowerManager (`GetBluetoothStatus`, `SetBluetoothStatus`,
  `BluetoothStatusChanged`) para ligar/desligar Bluetooth sem sudo; estado,
  ocupado, timeout e fallback ao Blueman Manager. A conexão com dispositivos
  já pareados continua nativa; novos pareamentos e remoções continuam no Blueman.
- A seleção de dispositivo de saída de áudio fica no popup principal;
  volume e nome do dispositivo têm hierarquia própria e truncamento seguro.
- Color daemon `NightLightActive`/`DisabledUntilTomorrow` para diferenciar
  agendamento, ativação efetiva e pausa. Mantém modo de compatibilidade.
- Mensagens de falhas contextualizadas, autorização, timeout e autenticação;
  cancelamento intencional não gera aviso; operação ocupada não é duplicada.
- Correção de conformidade: NetworkingEnabled é de leitura; ligar/desligar
  usa `org.freedesktop.NetworkManager.Enable(b)` no D-Bus.
- Novos perfis Wi-Fi parciais usam conclusão automática do libnm e agente de
  segredos existente do Cinnamon; não criam WirelessSecurity incompleto nem
  leem senhas. A ativação inicial assíncrona não valida sucesso final do Wi-Fi.
- Mantidos layout compacto (~56 px padrão), cores, responsividade, ícones à
  esquerda e integrações anteriores. Atualizadas as mensagens gettext nos
  catálogos inglês, português brasileiro e espanhol.
- Testes de tipos, build, serviços simulados, i18n, instalação/rollback.
  **Validação em uma sessão Cinnamon real pendente.**

---

# 0.1.0-alpha.10.2

- Use o ícone de personalização `configure_toolbars` no cabeçalho (com resolução
  pelo tema de ícones e alternativas), em vez do menu de três pontos. Área de
  botão perceptível mesmo sem hover; mantém o destino `xlet-settings` do applet.
- O padrão *Automático* usa a densidade compacta dos cartões da alpha.9 (56px),
  preservando as larguras e cores responsivas da alpha.10.1. Monitores com altura
  >=800px deixam de ativar automaticamente os cartões de 84px. O modo *Alto*
  continua disponível quando selecionado explicitamente pelo usuário.
- Ícones à esquerda, títulos e estados à direita, com as setas de navegação
  preservadas. Serviços, configurações e traduções sem alterações funcionais.
- Testes de regressão: escolha do ícone do tema, botão acessível, dimensões
  automáticas e largura adaptativa. Renderização Cinnamon real ainda pendente.

# 0.1.0-alpha.10.1

- Restore the alpha.9 icon-left / title-subtitle-right layout for all six home
  tiles, in BOTH tall and compact density modes. The alpha.10 default automatic
  mode no longer stacks an icon above the title.
- Retain alpha.10 monitor-dependent popup widths, tall/compact spacing, theme
  accent/tint logic, services, and installation/rollback behavior unchanged.
- Tile text width again reserves the icon badge, padding and navigation chevron,
  regardless of the chosen density. Preferences remain compatible.
- Adjust density-option translations for English, Brazilian Portuguese and Spanish;
  add a regression test for both layouts, alignment and labels.
- Visual acceptance on Cinnamon is still required.

# 0.1.0-alpha.10

Proportion, responsiveness and colors, from a desktop screenshot of alpha.9.
- Tile layouts "tall" (badge above text, ~84px) and "compact" (badge beside text) share the
  same actors; new setting Appearance > Tile layout (Automatic / Tall / Compact). Automatic
  picks tall when the work area is >= 800px high.
- Popup width follows the monitor: tall 19% of width (350..390px), compact 25% (380..400px);
  narrow monitors keep the available-width bound.
- Header keeps the "Quick controls" title on the home page (battery and options on the right).
- Accent as a soft wash: ON tiles and the active network row get the accent at 16% alpha, the
  badge keeps the solid accent. A theme accent is used only if chromatic; otherwise the custom
  accent color (default blue) applies and also colors slider fills. "None" stays neutral.
- Strings: "Tile layout", "Automatic", "Tall (icon above text)", "Compact (icon beside text)";
  the description of "Custom accent color" now says it is also used when the theme has none.
- Tests: 53 Node tests (new: monitor-driven layout/width, tall tile budgets, accent wash and
  slider tint, neutral-theme fallback).
- Still requires real Cinnamon visual acceptance: tall tile proportions, the wash intensity and
  the inline -slider-active-* override are not exercised by the simulated environment.

# 0.1.0-alpha.9

Second round of fixes from real Cinnamon screenshots.
- ListItem action: text is St.Button's own label (ClutterText child) instead of a nested
  custom St.Label that rendered blank on every row except the one that had changed state;
  explicit theme text color; accessible name restored after each label assignment.
- Battery: icon from UPower IconName, else level icons (battery-level-N[-charging]-symbolic,
  10% steps, battery-level-100-charged-symbolic when full); percentage nudged ~3px down to
  match the icon centre.
- Toggle tiles: main button gets square inner corners (cc-tile-split) so hover on each half
  fills it exactly instead of drawing two rounded pills.
- Dim labels created after the theme probe get the theme color at creation; inline style
  and dim color are joined with a space.
- Tests: 51 Node tests (new: St.Button label path, connected vs unconnected rows identical,
  late dim labels, split tile corners, UPower/level battery icons).
- Still requires real Cinnamon confirmation that the action text now paints on every row.

# 0.1.0-alpha.8

Fixes from alpha.7 screenshots on a real Cinnamon session.
- Toggle-tile chevron button now fills the tile height (y_expand) instead of sitting at its top.
- Tile text budget recalculated; popup width cap 400 px and inner width = width - 28
  (previously 36px of horizontal slack); tile badge 30px, smaller paddings.
- Battery icon next to the percentage in the home header.
- Secondary TEXT no longer uses actor opacity (offscreen rendering tinted sub-pixel
  glyphs blue/beige). It uses the theme foreground at 68% alpha, with a neutral
  .cc-dim fallback class. Icons keep opacity dimming.
- Row action / status / drive labels no longer combine x_expand=false with max-width
  (the action label rendered blank in the real menu); action label expands like tile titles.
- Level controls without a device chevron reserve its slot so slider tracks align.
- Active accent: read from the slider's `-slider-active-background-color` (the accent
  Mint-Y and the default theme define), NOT from `.popup-menu-item:active`, which Mint-Y
  paints neutral grey. Glyph color is black/white by luminance.
- New settings: Appearance > "Accent for active items" (Theme color / Custom color /
  Neutral) and "Custom accent color". Six new translated strings (en, pt_BR, es).
- Tests: 49 Node tests (new: tile text budget, theme accent + glyph contrast, custom/none
  accent choices, dim color, battery icon, action label rules).

# 0.1.0-alpha.7

Visual / hierarchy redesign. No new services, privileged operations or strings.
- Tiles: horizontal layout with a round icon badge; ON state uses the accent of
  the ACTIVE Cinnamon theme (selected popup-item colors, probed each time the
  menu opens, with a neutral stylesheet fallback) instead of near-invisible
  grey-on-grey emphasis. Toggle tiles get a divider before their chevron.
- Typography: one bold level; secondary text is smaller and dimmed by actor
  opacity (the theme keeps owning text color).
- LevelControl: single row (mute, slider, value, optional device chevron);
  removed the per-slider title and the bordered, dropdown-looking device chip.
- Header: no title on home, battery left, "more options" kebab right (no longer
  a second settings gear). Sub-pages keep Back + title.
- Stylesheet rebuilt on a short token scale (3 surfaces, 4 radii, 4 spacings);
  borders removed from cards, rows, actions and status text.
- Removable devices row shows the device name when exactly one is mounted.
- Tests: replaced the narrow-selector test with a single-row level control test;
  added tests for header, tile badge/dimming, theme accent probe and fallback,
  and stylesheet scale rules.
- Still requires real Cinnamon visual acceptance testing: the accent probe
  (Clutter.Color / get_theme_node) and the -slider-* overrides are not exercised
  by the simulated test environment.

# 0.1.0-alpha.6

UI/UX refinement based on alpha.5 screenshots in Cinnamon, Mint-Y Aqua and
Mint-Y Dark Blue. No new privileged operations or external services:
- Separate static status/info from real actions. KeyedList now has a
  noninteractive row and a separately focused St.Button for operations.
  Selected devices show passive status rather than fake buttons.
- Replace hand-drawn textual on/off affordances with Cinnamon's actual
  PopupMenu.Switch (theme-provided toggle-switch-intl) for Wi-Fi, night light
  and Do Not Disturb. Status is always read from the underlying service.
- Navigation-only tiles use a single click target; toggles retain separate
  primary control / details. Active state hierarchy is subtle and neutral.
- Prevent empty VPN pages repeating the disconnected state hero; Bluetooth
  off uses an informational notice rather than a toggle that requires root.
- Improve narrow viewport behavior, suppress decorative icons before core
  text, use action-specific fallback symbols, and allow the audio output
  selector to wrap into a second row.
- Preserve native themes, translations, no-sudo install with rollback, and
  Cinnamon Spices-compatible distribution.
- Still requires real Cinnamon visual acceptance testing for this version.

# 0.1.0-alpha.5

Redesign of detail pages based on real Cinnamon 6.6.9 / LMDE 7 alpha.4 screenshots:
- Do not duplicate status heroes when connection lists or controls already
  communicate state. Normalize section-title -> content -> advanced-link order.
- Network is interface-first: Ethernet/Wi-Fi rows with explicit actions, nearby
  networks and refresh control appear only when Wi-Fi is on.
- New action labels for connect/disconnect, device selection and eject/unmount.
  Responsive row controls fall back to icons at narrow widths, retaining the
  full action as an accessible name.
- VPN/Bluetooth show compact status plus saved/paired devices only as relevant;
  empty states are informative, not generic blank areas. Preserve Bluetooth
  administrator/PolicyKit workflow in Blueman.
- Output audio page includes its own volume slider and playback devices; input
  controls follow the same pattern. Night light and Do not disturb highlight
  toggles and leave settings in an explicit secondary action.
- Make muted microphone inactive rather than highlighting 'Muted' as enabled;
  show an unambiguous On/Off night-light summary on the home page.
- Neutral Cinnamon theme-derived surfaces only. TypeScript, PO translations in
  English/Brazilian Portuguese/Spanish, no privileged helpers.
- Expand simulated tests for hierarchy, action labels, empty states, narrow
  viewports and prevention of unexpected connectivity changes.
- Live Cinnamon visual and service testing is still required for alpha.5.

# 0.1.0-alpha.4

Improvements from real alpha.3 screenshots: Back focus, contextual details,
Night light/Do not disturb settings links, Blueman manager access and sections
for each module. Feedback from the real alpha.4 test motivated the alpha.5
hierarchy redesign.

# 0.1.0-alpha.3

Correções baseadas nas capturas reais da alpha.2 no LMDE 7 / Cinnamon 6.6.9:
- Substituídas linhas horizontais de cartões de largura fixa por `St.Table`
  homogênea, com orçamento único de largura para cabeçalho, grade, detalhes,
  sliders e rodapé. Uma coluna quando houver pouca largura disponível.
- Retiradas classes nativas `.button`/`.popup-menu-item` de widgets personalizados
  quando impunham mínimo/padding incompatível. Conteúdo de botões usa `x_fill`,
  textos alinhados à esquerda e superfície neutra discreta conforme o tema.
- Rede agora mostra interfaces Ethernet, adaptadores Wi-Fi, rádio Wi-Fi com
  alternância explícita e redes disponíveis; abrir o cartão não desliga a rede.
- Bluetooth: estado visível e gestão de dispositivos pareados na central; controle
  de energia passa pelo Blueman (sem Set privilegiado em Adapter1.Powered).
- Novos textos traduzidos em inglês, português brasileiro e espanhol.
- Testes de regressão adicionais para dimensionamento, separação de rede e ausência
  de comandos de energia Bluetooth com privilégios.
- Versão gerada e validada por testes automatizados, ainda não verificada visualmente
  em uma sessão Cinnamon após estas correções.

# 0.1.0-alpha.2

Feedback fixes from Cinnamon 6.6.9 / LMDE 7 screenshots:
- Make quick-control tiles clearly visible without imposing a fixed accent palette.
  Cards have a subtle neutral backdrop; active selections use the current Cinnamon
  theme's native popup-menu-item appearance.
- Fix zero-width network, VPN, Bluetooth and audio device labels by allocating
  explicit text-column widths and sizing their rows to the menu.
- Tighten vertical spacing, align secondary actions and add unobtrusive section
  separators, preserving the approved hybrid layout.
- Fix incorrect error banner: Cvc.MixerControl.open() does not return a boolean.
  Audio readiness is detected asynchronously via the state-changed signal.
- Add regression tests for the above.

# 0.1.0-alpha.1

Initial development package. Native hybrid UI, grouped/compact panel modes,
runtime service integrations and three-language gettext catalogs. Includes
source, generated applet, pinned build, test harness and a backup-aware
user-only installer.
