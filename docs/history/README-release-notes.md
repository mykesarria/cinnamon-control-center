# Notas de versão do antigo README (alpha.7 a alpha.120)

> Arquivo histórico. Até a alpha.120 o README acumulava as novidades de cada
> versão; elas foram movidas para cá sem alterações. O registro oficial de
> mudanças fica em [../CHANGELOG.md](../CHANGELOG.md). Links relativos abaixo
> foram ajustados para a nova pasta.

A alpha.120 reaproveita a preparação do menu entre aberturas e agrupa
atualizações de estado já refletidas nos controles.

A alpha.119 recupera a página, a rolagem e o foco de origem ao voltar.
Ethernet abre a lista de interfaces para controlar cada conexão.
Volume, microfone e brilho aparecem na vertical abaixo dos atalhos.

A alpha.117 mantém as conexões virtuais suspensas ao sair do modo avião
ligando apenas o Wi-Fi. A saída completa restaura as conexões anteriores.
O bloqueio é temporário e preserva a configuração dos perfis de rede.

A alpha.116 acrescenta o cartão **Redes virtuais** para bridges, VLANs e túneis
ativos no NetworkManager. Ele abre uma lista informativa com acesso às configurações
de rede. A visibilidade e a posição ficam na página **Atalhos** das preferências.

A alpha.115 reduz o trabalho na abertura e reaproveita as medidas dos cartões.
Consultas auxiliares começam depois do primeiro desenho; a fila de impressão
respeita seu cache curto ao reabrir. O rodapé usa botões circulares com rótulos,
e as ações de notificações têm altura e fonte iguais, sem esticar a largura.
[Medições e verificações](../audits/OPENING-PERFORMANCE.md).

A alpha.114 acrescenta dicas aos botões de ícone e às ações compactas de
dispositivos. Na central de notificações, ações atualizam texto/ícone sem perder
o foco; botões removidos ou indisponíveis devolvem a navegação ao cabeçalho da lista.
O contador do sino reserva a largura completa, inclusive em 99+ e com fonte ampliada.
[Correções e verificações](../audits/UI-POLISH.md).

A alpha.113 aproxima porcentagem e contador dos respectivos ícones no painel:
3 px dentro de cada par e 6 px entre indicadores diferentes.

A alpha.112 mostra sino e contador no painel quando há notificações no histórico.
No modo compacto, substituem temporariamente o ícone da central; ao esvaziar,
ele retorna. A opção Central de notificações também controla esse indicador.
[Capturas e validação no Cinnamon](../audits/NOTIFICATION-PANEL.md).

A alpha.111 acrescenta a opção **Mais controles → Controles adicionais →
Central de notificações**, ativada por padrão. Também reorganiza os avisos:
título e mensagem acima, aplicativo e data/hora no rodapé.
[Implementação e verificações](../audits/NOTIFICATION-PREFERENCE-TEXT.md).

A alpha.110 alinha data/hora no rodapé dos avisos e ordena o cabeçalho como
notificações | bateria disponível | ajustes.
[Capturas e validação](../audits/NOTIFICATION-DATETIME-HEADER.md).

A alpha.109 integra o histórico à subpágina da central, restaura o sino,
preserva os avisos ao clicar no texto e reduz atualizações redundantes.
[Correções, capturas e limites da análise de CPU](../audits/NOTIFICATION-CENTER-FIXES.md).

A alpha.108 acrescenta uma central de notificações no sino do cabeçalho,
com contador, avisos importantes, ações nativas e acesso ao Não perturbe.
[Implementação e validação](../audits/NOTIFICATION-CENTER.md).

A alpha.107 isola a montagem de mídias do processo do Cinnamon, acrescenta
notificações de remoção segura e corrige alinhamento/nitidez dos tooltips.
[Correções, traduções e validação](../audits/REMOVABLE-DEVICES-SAFETY.md).

A alpha.106 ajusta o corte das legendas, foco por mouse/teclado, cartão Ethernet
sem cabo e seletores que viram legendas quando há apenas um dispositivo.
[Correções e validação](../audits/INTERACTION-FIXES.md).

A alpha.105 concluiu a [auditoria visual e de responsividade](../audits/VISUAL-RESPONSIVENESS.md),
com melhorias nos estados dos botões, áreas clicáveis, navegação, cartões e legendas.
Foram aprovados 188 layouts,
com estados de interação e navegação também conferidos no Cinnamon real.

Na alpha.104, a validação integrada melhora rolagem em telas baixas, foco,
textos e acessibilidade. As 32 capturas e verificações nativas estão resumidas
no [relatório da fase 5](../audits/INTEGRATED-VALIDATION.md).

Na alpha.101, o indicador do microfone permanece no painel agrupado quando mutado,
com ícone riscado e tooltip explícito. Níveis baixo/médio/alto e volume 0% seguem
o estado do sistema; a central não muda o mute para atualizar a indicação.


> **Alpha para validação.** O limite de carga usa exclusivamente o UPower e as
> capacidades anunciadas pelo sistema. A compatibilidade depende também da
> implementação do serviço e do driver, além da presença dos arquivos de limites.

## Novidades da alpha.98 — troca automática de mídia

A identidade da faixa considera também a URL anunciada, corrigindo reprodutores
que reutilizam o mesmo caminho MPRIS para músicas diferentes. Atualizações
parciais da mesma mídia preservam a capa confirmada; outra faixa não herda sua
capa ou duração. A central relê capacidades e metadados por eventos e abertura,
sem consultas periódicas. Play e Pause respeitam suas permissões separadamente.

## Novidades da alpha.97 — fila e avisos de impressão

Corrigida a consulta que omitia trabalhos do CUPS: o identificador do trabalho
agora é solicitado explicitamente. O resumo e o painel sinalizam impressoras
ou trabalhos que requerem atenção, inclusive sem trabalhos pendentes. Motivos,
mensagens e estados informados pelo servidor aparecem na página da fila.
O botão de atualizar fica no cabeçalho da lista, seguindo o padrão do Wi-Fi.
Ao abrir, a central faz uma nova consulta; falhas preservam a última fila
conhecida, identificada como antiga. Ações continuam no gerenciador nativo.

## Novidades da alpha.96 — largura do texto restaurada

Título e artista voltam a aproveitar a largura disponível do cartão, como na
alpha.94. Removido o recuo da alpha.95, mantendo duas linhas com reticências,
capa proporcional e moldura quadrada opcional.

## Novidades da alpha.95 — texto alinhado à barra

O limite direito do título e do artista acompanha o fim da barra de reprodução.
O recuo considera a largura real da duração e o espaçamento do tema; sem barra,
o texto volta a ocupar a largura disponível. Duas linhas e reticências mantidas.

## Novidades da alpha.94 — capa original por padrão

Restaurada a apresentação sem moldura da alpha.92: capa inteira e proporcional,
limitada à área de 88 × 64px para manter o layout compacto. A moldura quadrada
passa a ser opcional, desativada por padrão, em **Geral → Aparência → Moldura
quadrada para a capa da mídia**. A troca aplica-se imediatamente à mesma capa.

## Novidades da alpha.93 — moldura quadrada para a capa

Moldura de 64 × 64px com cantos arredondados. A imagem fica inteira e
centralizada, com proporção preservada e fundo neutro nas áreas restantes.
A margem interna preserva também os cantos da imagem. O player mantém
175px de altura e o arquivo original não é alterado.

## Novidades da alpha.92 — player compacto e título estático

Capa e espaços internos menores, título em até duas linhas com reticências,
sem texto deslizante. Tempo decorrido, barra e duração ficam na mesma linha;
os botões de reprodução têm mais espaço entre si e seguem centralizados.
A largura permanece alinhada aos outros cartões da central.

## Novidades da alpha.91 — novo cartão de mídia

Aplicativo e fechar no topo; capa à esquerda, título e artista à direita.
A barra ocupa a largura do cartão, com tempos nas extremidades abaixo dela
e anterior/play/próxima centralizados no rodapé. Sem capa ou duração anunciada,
o cartão reduz sua altura. Identificação e ações continuam vindas do MPRIS.

## Novidades da alpha.90 — linha do tempo simples

Ícone simbólico de música, barra, tempo decorrido / total e ícone do aplicativo
compartilham uma única linha. Removidas a linha inferior de relógios e a divisão
em espaços associados à capa. O player mantém a capa inteira nas larguras compactas.

## Novidades da alpha.89 — alinhamento do player

Título, artista, barra e tempo decorrido compartilham a margem esquerda.
Anterior/play/próxima ficam centralizados sobre a barra. Os relógios usam uma
linha abaixo, mantendo duração e aplicativo divididos sob a capa. A barra pode
encolher em larguras compactas, evitando que a capa seja recortada pelo cartão.

## Novidades da alpha.88 — proporção e alinhamento

Trilhas verticais de 9px e puxadores de 18px equilibram os controles sem
reduzir a área de interação. Tempo decorrido e duração usam espaços iguais,
centralizados e alinhados à barra; em largura reduzida, usam o tamanho natural.

## Novidades da alpha.87 — estabilidade dos controles e da mídia

A descoberta DDC começa na inicialização e preserva monitores confirmados
nas releituras. Os puxadores verticais usam raio de 7px, equilibrado com a trilha.
A troca de faixa agrupa metadados transitórios, preserva a área da linha do tempo
até a nova leitura e impede saltos sobre dados antigos. Capas anunciadas reservam
seu espaço com um ícone do tema enquanto carregam. Duração e aplicativo ocupam
metades iguais sob a capa, centralizados e alinhados à barra.

## Novidades da alpha.86 — trilhas verticais mais finas

Som, microfone e brilho usam trilhas de 7px, iguais às horizontais, mantendo
altura, puxador, área de interação e integração com o tema.

## Novidades da alpha.85 — indicação de subpáginas

Os seletores de saída, microfone e monitores externos mostram uma seta à
direita, no mesmo padrão dos demais acessos a subpáginas. Fontes, ícones e
sliders continuam usando o tema do Cinnamon; superfícies neutras e geometria
permanecem no estilo do applet. O destaque respeita o tema ou a configuração
de cor, com a cor configurada como alternativa quando o tema é neutro.

## Novidades da alpha.84 — controles isolados e largura reduzida

Um único controle recupera o formato horizontal: ícone e título à esquerda,
seletor ou identificação do dispositivo acima à direita e porcentagem no fim
da barra. O rodapé vazio é removido, inclusive na subpágina com apenas um DDC.

Quando os grupos de som/microfone e brilho não cabem lado a lado, usam páginas
com bolinhas no padrão da grade de atalhos. Os controles permanecem verticais
em pares quando há espaço; não se transformam em uma pilha de barras horizontais.

O microfone mostra seu nível e ícone de sensibilidade. Nível 0% e mute continuam
estados distintos: a cor do botão reflete o mute real do servidor, sem gravação
automática de silenciamento ao baixar o nível.

## Novidades da alpha.83 — subpágina de brilho externo

Quando existe brilho nativo, o botão **Monitores externos** abre uma subpágina
na área de controles, com título e **Voltar** no alto, seguindo os seletores de
som e microfone. A subpágina dedica a largura aos monitores DDC, até dois por
página, com identificação e nível de cada um. Voltar ou Escape recupera os
controles principais. Sem brilho nativo, os controles DDC continuam diretos.

## Novidades da alpha.82 — cartões e paginação de brilho

Som e microfone ficam no mesmo cartão, ao lado do brilho, alinhados às bordas
do player e das demais seções. A faixa ocupa a largura disponível; um controle
isolado usa uma disposição horizontal compacta, sem colunas vazias.

O brilho mostra até dois controles por página, separando o grupo nativo dos
monitores externos. O seletor fica sob o brilho nativo; no grupo externo, cada
controle identifica seu monitor. A paginação e eventual rolagem vertical ficam
dentro do cartão de brilho, sem rolagem horizontal na central.

A API de brilho nativo instalada oferece um nível compartilhado. A central
apresenta esse único controle; não cria controles independentes a partir da
lista de telas físicas. Os monitores DDC usam suas capacidades já descobertas.

Voltar de um seletor com o mouse limpa o destaque anterior. A navegação pelo
teclado mantém o foco visível no seletor de origem.

## Novidades da alpha.81 — faixa de áudio e brilho

Som, microfone e brilho compartilham a faixa de controles verticais. O acesso
aos monitores externos fica sob o brilho nativo. Quando esse brilho não está
disponível ou está oculto, os controles DDC aparecem diretamente, identificados
pelo modelo abaixo do ícone. Capacidades ausentes não reservam colunas.

Os seletores de entrada/saída abrem uma lista compacta na área dos faders, com
botão de voltar. Monitores externos usam essa mesma área quando há brilho
nativo. Vários controles ou largura reduzida usam rolagem horizontal, inclusive
para acompanhar o foco do teclado. Alterar o nível do microfone preserva o mute.

No player, a duração fica junto da barra e o ícone do aplicativo na ponta direita.

## Novidades da alpha.80 — alinhamento e continuidade da mídia

Volume e brilho usam cartões mais estreitos, com fundo discreto e sliders
verticais mais altos. O seletor de saída fica abaixo do ícone de volume; o
controle de brilho reserva a mesma linha para manter ícones e escalas alinhados.
Um único controle continua centralizado, e os menus preservam a largura da central.

O player volta a separar os tempos: decorrido à esquerda e duração abaixo da
capa, acompanhada do ícone do aplicativo informado pelo MPRIS, quando disponível.
A última duração válida permanece associada à mesma faixa se o player a omitir
após um reposicionamento; faixas novas não herdam esses dados. Propriedades
invalidadas são recuperadas pelo GIO, sem consultas periódicas.

## Novidades da alpha.79 — player e controles verticais

O player reúne tempo decorrido e duração (`4:04 / 8:27`) ao lado de uma barra
compacta na coluna dos controles. A capa mantém sua proporção, sem uma duração
isolada abaixo dela.

Volume e brilho integrado ficam em controles verticais lado a lado, com valor
sempre visível. Se apenas um existir, ele ocupa um cartão centralizado; sem
suporte, não há espaço reservado. Em larguras muito pequenas, os cartões se
empilham. O seletor de saída mostra o dispositivo em linha própria, e seu menu
continua usando a largura completa da central. Ajustes detalhados e brilho
externo mantêm os controles horizontais existentes.

## Novidades da alpha.78 — duração alinhada à capa

Com capa à direita, a duração fica centralizada abaixo da imagem e a barra
termina antes dessa coluna. O tempo decorrido continua à esquerda. Sem capa,
durante seu carregamento ou em disposição compacta, a duração volta à largura
natural para não reservar espaço vazio. A proporção da imagem é preservada.

## Novidades da alpha.77 — continuidade durante reposicionamento

Falhas temporárias ao ler a posição ou eventos inválidos não apagam o último
valor válido da mesma faixa. A barra permanece disponível durante o avanço ou
retorno, com uma única nova tentativa de leitura para recuperar a sincronização.
Faixa nova, dados inicialmente ausentes e perda real de suporte mantêm suas
validações; nenhum sucesso de reposicionamento é presumido.

## Novidades da alpha.76 — barra na largura do cartão

A barra de tempo ocupa a largura inteira do cartão, abaixo do texto, dos
controles e da capa. O espaço abaixo da imagem passa a servir à navegação,
mantendo a proporção da capa e o alinhamento em tamanhos compactos.

## Novidades da alpha.75 — posição da mídia

O cartão de mídia mostra tempo decorrido, duração e uma barra de posição quando
o player disponibiliza esses dados pelo MPRIS. Clique, arraste ou use o teclado
para reposicionar a faixa quando o player permitir; sem essa capacidade, a barra
apenas informa o progresso. Sem duração ou posição válidas, ela fica oculta.

O relógio acompanha pausa, retomada, velocidade e eventos do player. Atualiza
somente enquanto o cartão está visível, sem consultas periódicas ao D-Bus.
Trocar de faixa/player ou fechar a central cancela ajustes pendentes. Comandos
usam o identificador da faixa, sem controlar a posição de uma mídia diferente.

## Novidades da alpha.74 — organização da página Monitores

Modos em ordem: somente tela integrada, somente telas externas, estender e
espelhar. O cabeçalho mostra apenas a combinação de teclado configurada, sem
botão para configurar atalhos nem parágrafo explicativo acima dos controles.

As informações identificam a escala (por exemplo, **Escala 100%**), resolução,
frequência, conexão e tela principal. Telas inativas são descritas como inativas;
a principal aparece primeiro. Um grupo espelhado não é apresentado como várias
telas principais independentes.

O botão de atualizar fica junto de **Telas conectadas**, com o mesmo comportamento
visual das outras páginas. A consulta inclui estado das telas e brilho externo
disponível; a confirmação aguarda ambas, e falhas ficam acessíveis no próprio botão.

## Novidades da alpha.73 — monitores e projeção

Novo atalho **Monitores**, com modos rápidos inspirados no seletor de projeção:
somente tela integrada, espelhar, estender e somente telas externas. A central
solicita os modos nativos do Muffin, oferecendo apenas os que têm os requisitos
anunciados. A lista mostra telas físicas conectadas, resolução, frequência e
escala atuais, mesmo sem suporte a brilho DDC/CI.

**Configurações de tela** abre o painel nativo para posicionamento, resolução,
escala, orientação e monitor principal. A central apresenta o atalho configurado
para alternar telas (normalmente Super+P), sem substituí-lo ou registrar uma
combinação concorrente. O botão para abrir a aba de atalhos foi retirado na alpha.74.

Os modos rápidos seguem a disposição automática e temporária do Cinnamon,
sem salvar um layout próprio. Ajustes persistentes, confirmação e reversão ficam
no painel nativo. A preferência e a posição do novo atalho podem ser alteradas
no editor de controles; o brilho externo continua com sua preferência independente.

## Novidades da alpha.72 — integração das auditorias

Integradas as melhorias válidas das auditorias com correções em oito pontos:
diálogos nativos para dispositivos removíveis, descoberta DDC sem resultados,
preservação do foco das listas, alinhamento de bateria/capas, fallback do ícone
do cabeçalho, valores acessíveis reais dos sliders e liberação dos recursos de
capas e players cancelados. A paginação mantém hover e foco pelo CSS do tema.

Os sliders nativos anunciam valor e estado no nome acessível e mantêm operação
por teclado. A interface de valor usa `St.GenericAccessible` somente quando essa
fábrica é oferecida pelo ambiente; ela não existe no Cinnamon 6.6.9 conferido.
A integração e o foco foram verificados com widgets temporários, sem alterar hardware. As APIs e os
pacotes do sistema permanecem os existentes; controles sem suporte ficam ocultos.
Consulte os resultados e limites em [VALIDATION.md](../VALIDATION.md).

## Novidades da alpha.71 — ícones de bateria próximos de 100%

De 95% a 100% durante carregamento, o ícone usa `battery-full-charging-symbolic`:
a família numérica não fornece `battery-level-100-charging-symbolic`. A correção
compartilhada atende painel, cabeçalho e baterias/UPS na lista de Energia, sem
confundir carregamento com carga completa. Valores não finitos não geram nomes
inválidos. Foram verificadas todas as porcentagens e os ícones em oito temas.

O pacote da alpha.71 continha somente esse ajuste e a versão. A integração das
auditorias, após corrigir as regressões encontradas, foi concluída na alpha.72.

## Novidades da alpha.70 — controles somente com capacidade disponível

O limite de carga exige suporte da bateria e a descrição das operações disponíveis
em `ChargeThresholdSettingsSupported` do UPower. A indicação genérica antiga,
sozinha, não habilita a ação. Capacidade ausente, inválida ou sem operações
reconhecidas mantém a bateria visível, sem botão para alterar limites.
O estado de um limite já ativo continua sendo apresentado em modo de leitura.

No ambiente atual com UPower 1.90.9, essa descrição não está disponível: a ação
fica oculta desde a abertura, inclusive após recarregar a central. Não é necessário
clicar para descobrir a indisponibilidade. A central acompanha mudanças de
capacidade pelo serviço, sem regras de fabricante, testes de gravação ou acesso
direto a sysfs. Se uma operação anunciada falhar no backend, a proteção da
alpha.69 continua retirando a ação; permissão negada e timeout não são confundidos
com ausência de suporte.

Nenhum pacote, serviço ou driver será instalado para disponibilizar o recurso.
O applet gerencia somente as APIs existentes e preserva os demais controles.

## Novidades da alpha.67 — abertura do popup

A página inicial, o tema e as dimensões são preparados antes de mostrar a central,
com os estados já disponíveis. A abertura usa somente uma transição de opacidade
de 120 ms no popup inteiro, respeitando as preferências de animação do Cinnamon.
Ajustes sem mudança de colunas ou controles preservam a grade montada. Consultas
aos serviços continuam assíncronas, sem atrasar a abertura à espera de hardware.

## Novidades da alpha.66 — transição suave

A troca entre seta, confirmação e aviso usa uma saída de 100 ms e uma entrada
de 150 ms. O desenho e a rotação mudam somente enquanto o ícone está invisível,
mantendo o botão no mesmo lugar. Novas tentativas cancelam transições anteriores;
fechar o popup ou desativar animações encerra a transição e restaura a opacidade.

## Novidades da alpha.65 — confirmação breve

Após uma atualização bem-sucedida, o botão mostra o ícone de confirmação por
1,2 segundo e volta à seta circular. Uma nova tentativa cancela essa espera;
atualizações de outros dados não prolongam a confirmação. Falhas mantêm o aviso
e seus detalhes. O retorno é apenas visual e não altera o resultado do serviço.

## Novidades da alpha.64 — atualização por ícones

Wi-Fi, interfaces de rede, Bluetooth, impressoras e monitores usam botões compactos
somente com ícone. O ícone gira durante a consulta e indica conclusão ou falha,
sem rótulos como “Atualizando...” e “Atualizado”. O nome da ação e os detalhes de
falha continuam na dica nativa; leitores de tela recebem o estado da operação.
A animação respeita a preferência do sistema.

## Novidades da alpha.63 — contratos com o ambiente

Antes de proteger Autoconnect, a central grava os valores anteriores e o dono
único do NetworkManager em um registro no diretório de execução do usuário.
Se houver recarga durante a restauração, os valores podem ser recuperados com
a rede global desligada, sem ativar conexões, rádio ou VPN. O estado é confirmado
por D-Bus antes da recuperação. Com a rede ligada, a central pede que ela seja
desligada primeiro. Registros de outro processo do NetworkManager são descartados;
falhas de escrita impedem aplicar a proteção sem um registro recuperável.
Esse registro não guarda credenciais nem reproduz a restauração completa de perfis.

VPNs e WireGuard ativos também aparecem quando seu perfil salvo não é legível.
A desconexão continua sendo solicitada ao NetworkManager. Luz noturna e
notificações respeitam bloqueios de escrita das configurações do sistema.

Atalhos usam a API de xlets do Cinnamon quando disponível, com tratamento de
conflitos e agrupamento nativo por instância/monitor. Mudanças em outras
preferências não refazem seu registro. Falhas das integrações internas opcionais
do agente de rede ou do posicionamento do popup ficam isoladas.

Perfis de energia validam as propriedades do endpoint antes de selecioná-lo;
negação ou timeout não autorizam mudar para outro serviço. Impressão descobre
python3-cups mesmo sem lpstat, consultando apenas a capacidade do software na
inicialização. O servidor CUPS continua sendo consultado sob demanda ou por eventos.

## Novidades da alpha.62 — cuidados na orquestração

Novas redes Wi-Fi deixam o NetworkManager completar a segurança conforme o AP e
o adaptador; segredos continuam pertencendo ao agente nativo. Uma conexão
corporativa ativa pode ser desconectada mesmo sem acesso ao seu perfil privado.
Ethernet sem capacidade de detecção de cabo não é apresentada como cabo ausente.

A proteção de Autoconnect na saída do modo avião desfaz gravações parciais quando
há falha, e a restauração completa devolve também os valores de interfaces
conectadas durante o modo offline. Perfis salvos não são editados por essa proteção.

Bluetooth distingue API ausente de permissão negada ou timeout. A ausência de
PowerState em BlueZ antigo não provoca desbloqueio global por rfkill, e a
restauração direta de rádios selecionados não desbloqueia os demais.

Montagem e remoção usam Gtk.MountOperation para os diálogos do sistema, liberando
o popup. Objetos removidos ou substituídos são rejeitados antes da operação.
Áudio e DDC ignoram valores não finitos; ajustes DDC aguardam a descoberta terminar.

## Novidades da alpha.61 — capacidades e estados reais

A rede distingue acesso limitado, portal cativo e ausência de internet quando o
NetworkManager fornece essa informação. O botão de autenticação abre a URL de
verificação configurada pelo serviço no navegador padrão; sem URL adequada, abre
as configurações de rede. Modems e demais interfaces deixam de ser apresentados
como desconectados apenas por não serem Ethernet ou Wi-Fi. A configuração dessas
interfaces é encaminhada ao Cinnamon.

Iluminação descobre os dispositivos anunciados pelo UPower, com alternativa para
a interface antiga e seleção quando há vários. Até 20 níveis, as opções continuam
discretas; escalas longas recebem um ajuste no detalhe, quantizado em inteiros
nativos, com confirmação e agrupamento de gravações. O cartão permanece como
ligar/desligar. Um nível aceso muito baixo aparece como <1%, e uma tentativa
bem-sucedida limpa o erro anterior do teclado.

Bluetooth respeita o adaptador de cada periférico e mostra ícone, carga e
identificação do adaptador quando fornecidos. Serviços específicos de rede,
serial e transferência são encaminhados ao Blueman; a central não implementa
agente de pareamento nem esses protocolos.

Impressão lê impressoras, padrão, estados e avisos pelo CUPS usando python3-cups
quando já instalado. Sem ele, usa lpstat com idioma estável e indica os estados
que não pode determinar. O total é separado de até 50 linhas de trabalhos
e 64 impressoras; a lista informa quando foi limitada. Eventos do notificador
local do CUPS agrupam novas leituras, inclusive com o menu fechado. Servidores
sem esse notificador mantêm a atualização manual. A fila específica abre no
system-config-printer, que continua responsável por cancelamentos e permissões.

## Novidades da alpha.60 — modo avião offline e saída seletiva

Modo avião passa a desligar globalmente as conexões do NetworkManager, incluindo
Ethernet, Wi-Fi, VPN e outras interfaces controladas. Bluetooth continua incluído.
Ao sair pelo próprio botão, a central restaura as conexões e os rádios anteriores.
Ao escolher Wi-Fi ou uma interface Ethernet, liga somente a interface escolhida,
sem restaurar as demais nem a VPN anterior. Os controles continuam acessíveis
com a rede global desligada pelo modo avião.

A restauração acompanha o estado real das ativações, mantém a espera por senha e
trata falhas, remoção de adaptadores e pedidos sucessivos. Perfis salvos permanecem
intactos. O estado de restauração pertence à sessão compartilhada do applet.

## Novidades da alpha.59 — iluminação do teclado e dica da bateria

Iluminação do teclado passa a ser um cartão de ligar/desligar com uma seta para
os níveis suportados pelo hardware. No equipamento de referência, as opções são
0%, 50% e 100%. O botão e a seleção de nível usam os mesmos inteiros reportados
pelo UPower, com leitura de confirmação. Ao ligar, restaura o último nível aceso
observado; se ainda não houver um, usa o menor nível disponível. Escalas com mais de
20 níveis usam aumentar/diminuir uma unidade do serviço, sem presets percentuais.

A dica da bateria mantém a apresentação e a posição junto ao ponteiro do Cinnamon,
com contenção nas bordas do monitor, inclusive com origem negativa e escala ampliada.
Fecha ao navegar ou fechar a central. O novo cartão pode ser ocultado e reordenado
pelas configurações existentes, sem substituir a ordem escolhida.

A central continua orquestrando serviços disponíveis: bateria de periférico não
implica suporte a iluminação. Não adiciona driver, acesso direto a LEDs/USB/HID,
controle universal de RGB, cores ou efeitos.

## Novidades da alpha.58 — retorno das ações de atualização

Wi-Fi continua recebendo mudanças do NetworkManager, com busca ao abrir a página
quando os resultados estão antigos e atualização manual. Não há varredura
periódica adicional. O botão anima o ícone até a conclusão da busca,
seguido de confirmação ou falha com detalhes na dica de ferramenta
(a partir da alpha.64, sem rótulo de estado visível).

O mesmo retorno aparece nas consultas de Ethernet, dispositivos Bluetooth
pareados, impressoras e monitores. Atualizações não bloqueiam conexões,
interruptores nem navegação. A animação respeita a preferência do sistema.

## Novidades da alpha.57 — energia e baterias

O indicador de bateria abre a página Energia, com estimativas de autonomia e carga,
baterias individuais, nobreak e periféricos. Níveis aproximados não viram percentuais
precisos. O link Configurações de energia continua disponível nessa página.

A iluminação do teclado aparece junto ao brilho da tela quando suportada, inclusive
para desligá-la. Roda do mouse e setas usam os passos nativos do hardware; a leitura
final reconcilia mudanças feitas por teclas ou outros aplicativos durante um ajuste.

Perfis explicam seu efeito, limitações por temperatura/posição e solicitações de
aplicativos. O limite de carga é oferecido por bateria compatível, usando o UPower,
com confirmação do estado real. Abrir a central não muda esses estados nem a política
de suspensão, tampa ou avisos do Cinnamon.

## Novidades da alpha.56 — ordenação de redes por sinal

A Ethernet desconectada podia interferir na comparação entre redes Wi-Fi,
deixando redes fortes no fim da lista. A ordenação agora agrupa os tipos de
interface antes de comparar os sinais: rede conectada primeiro, tentativa em
andamento em seguida e demais redes do sinal mais forte para o mais fraco.
Quando há vários perfis de uma rede, o perfil ativo precede os demais.

## Novidades da alpha.55 — correções de rede, Bluetooth e acessibilidade

Quando há vários perfis compatíveis com a mesma interface ou rede Wi-Fi, a lista
oferece uma linha para cada perfil. A reconexão rápida de Ethernet prefere o último
perfil utilizado. Perfis existentes mantêm suas senhas, prioridades e configurações.
Interfaces não gerenciadas, indisponíveis ou sem firmware mostram o motivo e não
oferecem conexão; o painel distingue conexão em andamento de rede offline.

Falhas de ativação, inclusive automáticas, usam uma notificação nativa com texto
seguro, além do aviso na central. A autenticação de VPN suspende o prazo da tentativa
enquanto o NetworkManager espera credenciais, retomando-o ao sair desse estado.

Bluetooth acompanha cada dispositivo separadamente: uma tentativa pode ser
cancelada, outro dispositivo pode conectar e o rádio pode ser desligado pelo botão
ou pelo modo avião. Respostas antigas não alteram tentativas novas.

Cartões de ligar/desligar e interruptores expõem seu estado marcado à acessibilidade.
O título da música respeita a preferência nativa de animações do Cinnamon; com
animações desativadas, fica estático e abreviado. A correção de fechamento da
alpha.54 permanece preservada.

## Novidades da alpha.54 — fechamento direto das subpáginas

Ao fechar a central, a subpágina ou lista expandida permanece intacta durante a
animação. A página principal, a primeira página de atalhos e os controles
recolhidos são preparados na próxima abertura. O clique externo continua usando
o fechamento nativo do Cinnamon. A busca de Wi-Fi e o movimento do título da
mídia param imediatamente ao fechar.

## Novidades da alpha.53 — escolhas sem travamento

Desligar Wi-Fi durante autenticação e conectar Ethernet não exige aguardar o
comando do rádio. Cliques rápidos de ligar/desligar mantêm a última escolha;
a lista aceita uma rede enquanto o rádio termina de ligar. É possível voltar a
conectar durante uma desconexão, e cancelar VPN antes da resposta inicial.
Botões de rede não são desativados apenas por estarem processando uma ação.
Estados fisicamente indisponíveis continuam descritos como indisponíveis.
Avisos distinguem rede desaparecida, falha ao obter endereço e perda de conexão.

## Novidades da alpha.52 — redes independentes e autenticação

Conexões são acompanhadas por interface: uma tentativa de Wi-Fi não bloqueia
Ethernet, desligamento do rádio, navegação ou atualização da lista. A rede só é
marcada como conectada após a ativação; durante a tentativa, é possível cancelar
ou escolher outra rede. Pedidos de senha usam o agente nativo do Cinnamon, com
passagem do foco e sem expirar enquanto o usuário responde à autenticação.

Modo avião desativa globalmente as conexões gerenciadas pelo NetworkManager
(Ethernet, Wi-Fi, VPN e demais interfaces controladas), além do Bluetooth.
Desligar pelo botão de modo avião restaura os rádios e as conexões anteriores,
com seus perfis originais e VPN após a conexão de base. Escolher Wi-Fi ou uma
interface Ethernet sai do modo avião e ativa apenas essa interface, sem reproduzir
o estado anterior. O bloqueio de reconexão das demais interfaces usa a propriedade
temporária Autoconnect do dispositivo; prioridades, senhas e perfis salvos não são
editados. Loopback fica fora da restauração.

## Novidades da alpha.51 — hover das setas nos limites das páginas

Ao chegar à primeira ou à última página, a seta desativada limpa o hover mesmo
quando não recebe o evento de saída do ponteiro. O fundo também é removido
quando o botão deixa de ser interativo. O foco na seta habilitada continua visível
para quem navega pelo teclado.

## Novidades da alpha.50 — distância personalizável do painel

Em **Tamanho → Dimensões e espaçamento → Distância do painel**, escolha de
**0 a 32 px**, com padrão de **2 px**. O valor 0 encosta a central no painel.
A distância considera o lado real de abertura, a escala e as margens do tema;
o alinhamento ao longo do painel permanece estável. Cada instância tem seu
próprio valor. Restaurar os tamanhos padrão também restaura essa distância.

## Novidades da alpha.49 — proximidade do painel e painéis flutuantes

A distância visual do painel passa de 8 para 4 px lógicos. A abertura usa o
retângulo real do painel proprietário, incluindo deslocamento da borda da tela,
em vez de deduzir sua posição pela altura do painel. O cálculo é local ao menu
da central, respeita os limites da área de trabalho e considera os quatro lados.
A referência estável dos indicadores e a altura flexível continuam preservadas.

## Novidades da alpha.48 — posição consistente entre aberturas

Fechar e reabrir a central conserva a referência de posição, mesmo quando
indicadores de microfone, energia e outros mudam com o menu fechado. A referência
permanece dentro da área dos indicadores em cada abertura, para evitar distância
ou desalinhamento após grandes mudanças no grupo. Mudanças reais no painel, sua
disposição ou monitor renovam a referência, inclusive com a central fechada.
A posição é mantida durante a vida de cada instância,
sem gravar coordenadas nas preferências.

## Novidades da alpha.47 — posição estável durante mudanças de estado

Ao ligar/desligar microfone, mudar o perfil de energia ou atualizar outros
indicadores, o popup conserva a âncora da abertura. O conjunto de ícones continua
ocupando apenas o espaço necessário, sem arrastar a central lateralmente.
Reabrir o menu ou mudar monitor, orientação ou tamanho do painel renova a âncora.
A altura continua flexível e as páginas mantêm sua largura configurada.

## Novidades da alpha.46 — várias instâncias e múltiplos painéis

Agora é possível adicionar Control Center mais de uma vez pelo gerenciador de
Applets, inclusive em painéis diferentes. Cada instância tem suas próprias
preferências de aparência, tamanho, ordem, visibilidade e botões personalizados.
Novas instâncias começam com os padrões; a instância existente mantém sua configuração.

Rede, áudio, Bluetooth, energia, modo avião e demais integrações compartilham
uma sessão de serviços, refletindo o mesmo estado do sistema sem duplicar os
controladores. Remover uma instância não encerra os serviços usados pelas demais.
Cores, listas e paginação ficam isoladas, incluindo widgets de páginas ocultas.

As preferências antigas são copiadas uma única vez de `control-center@cinnamon-dev.json`
para `<ID>.json`. O arquivo original é conservado para restauração. A migração
respeita arquivos por instância já existentes. A inicialização também evita
medições de atores fora do painel e chamadas de ícone inválidas.

Validação nativa com duas instâncias no mesmo painel, incluindo preferências
independentes, paletas em memória, orientação de instância oculta e remoção segura.
Outros monitores e painéis verticais físicos ainda precisam de validação visual.

## Novidades da alpha.45 — ícones maiores e configurações visíveis

Bloquear, Configurações, Sair e Desligar usam ícones de 24 px, antes 17 px,
centralizados nos respectivos botões. O atalho de personalização do cabeçalho usa
um SVG simbólico próprio de ajustes que acompanha a cor do tema, evitando ícones
com cor clara fixa. O cabeçalho conserva seu tamanho e alinhamento com a bateria.

Verificação visual em quatro temas aplicados somente ao menu: Cinnamon,
Mint-Y-Blue, Mint-Y-Dark-Blue e Mint-X. O tema global e a âncora do painel
permaneceram inalterados.

## Novidades da alpha.44 — compatibilidade de dimensões com temas

A central mantém uma margem externa de 8 px, inclusive em temas que deixam os
menus encostados no painel. O espaço disponível considera preenchimentos, bordas
e margens reais do tema, tanto na largura quanto na altura das listas e na altura
mínima personalizada. As cores e os formatos continuam seguindo o tema ativo.

Trocar o tema com a central aberta atualiza aparência, dimensões e posição,
inclusive quando os estilos do applet terminam de carregar depois do tema.
Verificação nativa em oito temas das famílias Cinnamon, Mint-Y, Mint-L e Mint-X,
com páginas curtas, listas extensas e altura personalizada.

## Novidades da alpha.43 — tamanho do ícone do cabeçalho

Em Geral → Cabeçalho, ative a personalização e escolha Tamanho do ícone do
cabeçalho. Padrão de 24 px, intervalo de 16 a 48 px. Valores inválidos recebem
fallback; valores excessivos são limitados também no código. O título reserva
espaço para o ícone maior, mantendo a largura da central e os controles do cabeçalho.
O modo automático conserva 24 px e o tamanho personalizado fica salvo.

## Novidades da alpha.42 — destaque das setas de paginação

Setas e bolinhas compartilham o tratamento de destaque: após clicar e retirar o
mouse, o fundo desaparece. Pelo teclado, o foco permanece visível, inclusive ao
chegar à primeira ou última página. Preferências e posição no painel preservadas.

## Novidades da alpha.41 — ordem do Wi-Fi e rolagem de listas

A rede conectada fica primeiro; as demais aparecem do sinal mais forte para o mais
fraco. Empates usam nome e identificador para manter a ordem estável. Pontos de
acesso duplicados conservam o mais forte, preservando o ponto conectado quando houver.
A ordenação vale também quando há mais de um adaptador Wi-Fi.

Listas extensas de Wi-Fi, Ethernet, Bluetooth, VPN, áudio, impressoras e monitores
passam a rolar dentro da área disponível. As expansões de saídas de som e brilho
externo usam a mesma proteção. Cabeçalho, controles externos à lista e links de
configuração continuam visíveis, sem mudar a largura da central. Listas curtas
mantêm altura natural, sem barra de rolagem.

Roda do mouse, arraste da barra e foco por teclado foram conferidos no Cinnamon.
Atualizar a lista preserva a rolagem; abrir outra página começa no topo.

## Novidades da alpha.40 — bateria e configurações de energia

O ícone usa a porcentagem e o estado do UPower, em níveis de 10%, em vez do nome
genérico que pode representar 75% como bateria cheia. Carregando e totalmente
carregada têm variantes distintas; carga suspensa não aparece como carregando.
Cabeçalho e painel compartilham o mesmo cálculo.

Clique no ícone ou na porcentagem da bateria no cabeçalho para abrir
**Configurações de energia / Power Settings**. O conjunto é um botão acessível por
teclado, centralizado e da mesma altura do botão de ajustes. No painel agrupado,
a ordem final passa a ser **som → brilho → bateria + % → impressoras → player**.
A bateria continua disponível se o brilho for ocultado, e a opção de mostrar a
porcentagem no painel permanece preservada.

## Novidades da alpha.39 — cabeçalho personalizável

O cabeçalho da página principal mostra somente o ícone por padrão, acompanhando o
menu de aplicativos nativo do Cinnamon. Se houver vários menus, prioriza o do mesmo
painel. Sem menu nativo, usa o ícone padrão da distribuição e, se indisponível, um
ícone genérico. O reconhecimento ocorre ao atualizar/abrir a central, sem sondagem
periódica nem alteração das configurações do menu.

Em **Configurações do applet → Geral → Cabeçalho**, ative **Personalizar ícone e
texto do cabeçalho** para escolher um ícone do tema ou arquivo de imagem e escrever
um texto opcional. Texto vazio mantém somente o ícone. Textos longos são abreviados
no espaço disponível; o ícone permanece em 24 px e não desloca bateria ou ajustes.
As páginas internas preservam seu botão Voltar e seus títulos.

Validação adicional no notebook Dell Latitude 3450 do usuário, no perfil `myke`,
com bateria e brilho nativo reais. Instalação e backup usam a home atual; nenhum
caminho do antigo perfil é necessário para o funcionamento.

## Novidades da alpha.38 — áudio sem saída disponível

Sem saída de áudio reconhecida pelo servidor, o volume, o seletor de saídas e seu
indicador no painel ficam ocultos. A saída automática fictícia `auto_null`
("Dummy Output") e seu monitor também são excluídos. Conectar uma saída válida
restaura o controle pelos eventos normais do mixer, sem alterar volume ou mute.
Fones USB, Bluetooth, HDMI e roteamentos virtuais válidos continuam permitidos;
o microfone mantém sua disponibilidade independente.

Regressões adicionais conferem que a ausência da configuração de luz noturna ou
dos perfis de energia oculta seus atalhos e indicadores. A luz noturna mantém o
caminho por configuração nas versões sem propriedades de estado do daemon Color.

## Novidades da alpha.37 — disponibilidade dos módulos

Ethernet aparece quando existe uma interface cabeada; Wi-Fi, quando existe uma
interface sem fio. Ethernet sem cabo e Wi-Fi desligado ou bloqueado continuam
visíveis, com seu estado real. Conectar/remover uma interface atualiza a central,
sem alterar a outra rede nem as preferências de visibilidade.

Bluetooth exige adaptador detectado pelo BlueZ. Ter apenas o Blueman instalado
não cria um controle; desligar o rádio mantém o atalho disponível para religá-lo.
Perder o serviço ou remover o último adaptador limpa dispositivos antigos da
interface, e a reconexão reavalia a disponibilidade.

Modo avião fica disponível quando há interfaces de rede ou Bluetooth; máquinas
apenas com Ethernet também podem ficar offline. Com apenas Bluetooth, funciona
sem depender do NetworkManager. Brilho, bateria, áudio, VPN e perfis de energia continuam seguindo suas
capacidades detectadas. As rotas existentes para APIs atuais e legadas de energia,
BlueZ sem Blueman e áudio sem eventos de dispositivos permanecem verificadas por
testes. A versão de Cinnamon validada na sessão continua sendo 6.6.9.

## Novidades da alpha.36 — botão sozinho na página

Um controle sozinho mantém a mesma largura dos botões das páginas completas,
alinhado à esquerda. Linhas incompletas preservam o mesmo alinhamento. A central
mantém sua largura; em telas estreitas, o layout continua usando uma coluna.

## Novidades da alpha.35 — ordem dos indicadores

No painel agrupado, a bateria e sua porcentagem ficam primeiro. Os indicadores
seguintes acompanham imediatamente a ordem escolhida em **Configurações do applet
→ Atalhos**. Rede cabeada e Wi-Fi compartilham um indicador, na posição do primeiro
desses controles que estiver visível e tiver interface disponível.

Depois dos atalhos, a ordem é **som → brilho → impressoras → player**. Impressoras
aparece quando há trabalhos na última consulta da fila; essa consulta continua
ocorrendo ao abrir a central ou atualizar a página de impressoras. O player aparece
durante a reprodução. Os demais indicadores mantêm suas regras de disponibilidade
e estado; itens ocultos não acrescentam ícones. O modo compacto mantém um ícone.

## Novidades da alpha.34 — altura flexível e bateria no painel

Todas as páginas, inclusive a principal, ajustam a altura ao conteúdo por padrão.
Páginas com poucos atalhos encolhem sem deixar uma área vazia; a largura e a
posição horizontal permanecem estáveis. Em **Configurações do applet → Tamanho**,
desative **Altura flexível** para definir uma **Altura mínima personalizada**.
Se o conteúdo precisar de mais espaço, a central cresce para preservar os controles,
sem rolagem. O valor personalizado anterior é mantido.

Na alpha.34, a bateria aparecia por último; a alpha.35 a move para o início. A porcentagem
acompanha o nível e aparece ao lado do ícone por padrão; pode ser desativada em
**Configurações do applet → Geral → Painel**. Sem bateria, o conjunto fica oculto;
o modo compacto mantém seu único ícone.

## Novidades da alpha.33 — altura das páginas e estado da rede

A largura e a posição horizontal permanecem estáveis ao navegar. A altura de
referência vale para a página principal; páginas internas, como Ethernet, Wi-Fi e
Bluetooth, usam apenas a altura necessária e crescem conforme seus itens.

O indicador de rede permanece no painel quando existem interfaces habilitadas nas
preferências, mesmo sem conexão ativa. Funciona com apenas Ethernet, apenas Wi-Fi
ou ambas, sem duplicar o indicador. Uma conexão primária antiga não mantém o ícone
de conectado depois que as interfaces se desconectam. O perfil de energia aparece
antes da rede; balanceado continua oculto. A ordem do painel permanece independente
da ordem personalizada dos atalhos naquela revisão; a alpha.35 passa a acompanhá-la.

## Novidades da alpha.32 — paginação e indicadores do painel

O fundo das bolinhas deixa de permanecer aceso após clicar e retirar o mouse.
A página selecionada continua marcada pela bolinha, e o foco de teclado mantém
seu destaque, inclusive quando a faixa de páginas precisa ser recriada.

No modo de indicadores agrupados, brilho disponível aparece antes do volume.
Bluetooth aparece quando ligado, diferenciando conexão de dispositivo; desligado
fica oculto. Desempenho e economia de energia aparecem com o ícone do perfil;
balanceado permanece oculto. Modo noturno aparece quando ativo, acompanhando os
indicadores existentes de rede, VPN, modo avião, microfone, não perturbe e bateria.
Controles ocultos nas preferências não acrescentam seus indicadores; o modo de
ícone compacto continua disponível. O brilho externo usa monitores já detectados
ao abrir a central, sem acrescentar consultas periódicas em segundo plano.

## Novidades da alpha.31 — player e leitura dos títulos

O player aparece imediatamente acima do volume, com 16 px entre o texto e a capa
e 4 px entre título e artista. Capa e controles permanecem dentro de suas áreas.

Durante a reprodução, títulos que excedem a largura disponível deslizam para a
esquerda a 30 px/s. Uma cópia acompanha o final para manter a passagem contínua;
há uma pausa de 1,8 segundo sempre que o início chega à posição de leitura.
Não há parada no final. Ao pausar, o título volta ao início e fica parado; ao
retomar, começa novamente com a pausa de leitura. Títulos curtos não se movem.
Fechar/ocultar o player ou sair da página principal interrompe e reinicia a animação.

## Novidades da alpha.30 — altura do indicador de bateria

O indicador de bateria preenche a mesma altura do botão de ajustes ao lado,
mantendo ícone e porcentagem centralizados. A altura acompanha o cabeçalho,
sem fixar o tamanho em pixels nem reduzir o botão de ajustes.

## Novidades da alpha.29 — brilho nativo e bateria

O brilho nativo do notebook recebe cabeçalho com ícone e título nas mesmas margens
do volume. O slider permanece visível e usa o serviço de energia do Cinnamon,
sem depender de `ddcutil`. O cabeçalho não oferece expansão sem uma lista para abrir.

Ícone e porcentagem da bateria ficam juntos em um indicador discreto no cabeçalho,
centralizados verticalmente e com texto legível. O ícone continua acompanhando
o nível e o carregamento informados pelo UPower. Sem bateria, o indicador desaparece.
Layout conferido em simulação na sessão real; validação física em notebook pendente.

## Novidades da alpha.28 — interação do volume e área de impressoras

Todo o cabeçalho do volume abre a lista de saídas, como no brilho: ícone, título,
nome do dispositivo e seta compartilham a mesma área clicável. O ícone superior é
fixo; o botão de mute abaixo continua refletindo o estado do som, com slider visível.

Impressoras e dispositivos removíveis ficam agrupados com as ações de sessão no
final da central, sem aumentar o espaço entre eles quando a altura cresce. Ocultar
esses controles também oculta os divisores correspondentes. A altura configurada
continua sendo uma referência mínima; seu espaço excedente fica na área central.

## Novidades da alpha.27 — alinhamento do volume

O cabeçalho de volume passa a seguir o brilho: ícone e título à esquerda, saída
selecionada à direita e seta de expansão alinhados verticalmente. Nomes longos usam
reticências sem invadir o título ou a seta. O slider e o mute continuam à mostra;
somente a lista de saídas expande. Impressoras e dispositivos removíveis recebem
as mesmas margens laterais dos cabeçalhos de volume e brilho.

## Novidades da alpha.26 — player compacto e fechamento

Título/artista e controles ficam agrupados à esquerda; a capa, maior, fica à direita
sem deformação (até 104 × 64 px dentro de uma área fixa de 104 × 80 px). Os botões respondem a hover, foco e pressão.
A capa fica sempre centralizada verticalmente na área à direita, mantendo a
posição anterior do cartão. Imagens maiores são reduzidas com proporção preservada.
O X discreto fica no canto superior direito, sem reservar coluna ou deslocar a capa;
passar o mouse realça apenas seu ícone, sem acrescentar fundo.

Clicar no X oculta o player sem pausar a mídia ou alterar preferências. Abrir e fechar
apenas a central mantém o player oculto; ele reaparece ao retomar a reprodução ou
quando outra faixa/mídia começa a tocar. O fechamento é temporário nesta instância.
Em áreas muito estreitas, o conteúdo se empilha preservando acesso aos controles.

## Novidades da alpha.25 — capa e thumbnail

Quando o reprodutor fornece uma imagem via MPRIS, ela aparece à direita do texto,
com proporção preservada e limitada à área de 64 × 64 px. Título e artista ficam
centralizados verticalmente ao lado dela. Sem capa, ou se o carregamento falhar,
o texto ocupa toda a largura. Arquivos locais e URLs HTTP/HTTPS são carregados
assincronamente pelo Cinnamon; não há busca externa de capas por título.

## Novidades da alpha.24 — player de mídia

Título e artista passam a ocupar a largura disponível do cartão, com os botões
anterior, reproduzir/pausar e próxima faixa centralizados abaixo. O cartão ganha
espaço vertical e destaque discreto para reproduzir/pausar; acompanha a largura
da central e preserva as ações e permissões MPRIS.

## Novidades da alpha.23 — expansão e páginas

A largura permanece fixa em todas as páginas. A altura configurada passa a ser uma
referência mínima: a central cresce conforme o conteúdo, sem área de rolagem vertical.

Os atalhos aparecem em páginas de **seis botões por padrão**, mantendo a ordem
personalizada. Em **Configurações → Tamanho → Botões por página**, escolha de 1 a 12.
As bolinhas indicam a página atual e permitem trocar de página; as setas também
permitem navegar. Com muitas páginas, até sete bolinhas ficam visíveis por vez.

O slider e o botão de mudo do volume permanecem visíveis. Somente a lista de saídas
de áudio é expansível; abri-la fecha os níveis de brilho dos monitores e vice-versa.
Os ajustes anteriores, botões personalizados e estados dos dispositivos são preservados.

## Novidades da alpha.22 — seus próprios botões

Em **Configurações → Atalhos**, os interruptores ativam/desativam a presença dos
controles na central. Ocultar Bluetooth, por exemplo, também remove seu indicador
quando aplicável, sem desligar o dispositivo ou impedir o uso por outro aplicativo.

Em **Configurações → Botões personalizados → Adicionar botão**, escolha um nome,
um ícone do tema ou uma imagem local e o comando de um programa/script. Não existe
uma lista fechada de funções: o botão executa a ação implementada pelo programa.
É possível editar, ativar/ocultar, reordenar e remover os botões criados.

Use um executável com argumentos ou o caminho de um script, colocando caminhos com
espaços entre aspas. Não há expansão automática de shell, variáveis, pipes ou `~`.
Salvar, abrir a central ou ativar a visibilidade não executa o comando; somente
clicar no botão o executa. Falhas de interpretação/inicialização aparecem na central.
O lançamento é assíncrono e não acompanha o resultado final de programas externos.

Os personalizados aparecem depois dos botões do sistema, com ordem própria. São
botões de ação, sem consulta automática ao estado externo do programa ou script.
Os sliders de volume/brilho e as ações de sessão permanecem separados dessa lista.

## Novidades da alpha.21 — tamanho e rodapé

Em **Configurações do applet → Tamanho**, ajuste largura, modo de altura, densidade
dos blocos e altura mínima dos botões de sessão. **Restaurar tamanhos padrão** redefine
somente esses ajustes e a quantidade de botões por página, preservando cores,
visibilidade e ordem dos atalhos.

A largura padrão aumenta e os botões de sessão ganham mais espaço vertical, com
ícone e texto centralizados. Desde a alpha.23, todas as páginas mantêm a mesma largura;
desde a alpha.34, a altura é flexível por padrão. A altura personalizada opcional
é um mínimo e cresce com o conteúdo, sem rolagem. Os cartões mantêm sua densidade
quando sobra espaço.
As dimensões respeitam a área disponível do monitor e a escala da interface.

Os valores em pixels lógicos dimensionam o conteúdo; o tema acrescenta seus
preenchimentos e bordas. Na alpha.21, os padrões de 420 × 640 resultaram em
popup de 474 × 690 px, com botões de sessão de 64 px de altura, antes 49 px.
Com altura flexível, a dimensão vertical acompanha os controles visíveis.

## Novidades da alpha.20 — configurações

- **Geral:** painel, atalho de teclado e cor de destaque. O seletor de cor
  personalizada aparece quando essa opção é escolhida.
- **Atalhos:** lista com posição numerada, ícone, nome, interruptor de visibilidade
  e setas em cada linha. As alterações são imediatas; o foco acompanha o item movido.
- **Tamanho:** dimensões, layout dos blocos e altura dos botões de sessão.
- **Mais controles:** volume, brilho e integrações opcionais, separados dos atalhos.

As preferências existentes e a ordem personalizada são preservadas. Os interruptores
do editor mostram ou ocultam atalhos na central, sem ligar/desligar recursos do sistema.

## Novidades da alpha.19 — ordem dos atalhos

A ordem padrão passa a ser Ethernet, Wi-Fi, Bluetooth, Modo avião, Modo de energia,
Microfone, Não perturbe e Modo noturno, da esquerda para a direita em cada linha.
VPN continua opcional e aparece logo depois de Bluetooth, antes de Modo avião, quando configurada.

Em **Configurações do applet → Atalhos**, use as setas ao lado de cada item.
A ordem é salva por instância e aplicada imediatamente.
Módulos ocultos ou indisponíveis mantêm sua posição quando voltam a aparecer.
**Restaurar ordem padrão** redefine apenas a ordem, preservando as outras preferências.

## Revisão da alpha.18.1 — áudio

A libcvc devolve o zero de sucesso do PulseAudio como false em MixerControl.open.
A disponibilidade do áudio agora depende do sinal real state-changed/READY, como
no applet nativo do Cinnamon, sem gerar alerta falso enquanto a conexão abre.

## Novidades da alpha.18 — controles independentes e alinhamento

- **Ethernet:** área principal conecta/desconecta a rede cabeada, enquanto a
  seta abre somente os detalhes. Não usa Enable(false) global e não altera
  WirelessEnabled; ligar/desligar Wi-Fi também não altera Ethernet.
- **Estado:** o botão acompanha a conexão real e bloqueia cliques repetidos
  durante a operação. A seta continua disponível sem cabo ou rede habilitada.
- **Modo de energia:** nomes centralizados verticalmente com os ícones,
  sem reservar uma segunda linha para o subtítulo vazio. Linhas com detalhes
  reais continuam mostrando seu subtítulo.
- **Várias interfaces cabeadas:** desligar desconecta as Ethernet ativas;
  religar conecta uma interface elegível. A página permite controlar as
  outras interfaces individualmente.

Resultados e limites em [docs/VALIDATION.md](../VALIDATION.md).

## Novidades da alpha.17 — Ethernet, Wi-Fi e modos de energia

- **Ethernet:** cartão dedicado abre interfaces cabeadas e suas ações
  Conectar/Desconectar. Abrir o cartão não desliga toda a rede nem afeta Wi-Fi.
- **Wi-Fi:** página independente com rádio, redes próximas e atualização.
  O ícone usa o sinal sem fio mesmo quando Ethernet é a conexão principal.
  A busca só ocorre com a página Wi-Fi aberta e o rádio disponível.
- **Energia:** a seta abre Desempenho, Balanceado e Economia de energia,
  conforme os perfis oferecidos pelo daemon. A seleção atual recebe a marca.
  O botão principal volta ao Balanceado ou restaura o último perfil escolhido
  durante esta instância; ambos os modos não balanceados ficam destacados.
- **Integração:** prefere org.freedesktop.UPower.PowerProfiles e mantém
  compatibilidade com net.hadess.PowerProfiles. Aguarda confirmação do estado,
  impede pedidos sobrepostos e trata indisponibilidade, permissão e timeout.
- Se o NetworkManager estiver globalmente desligado, as páginas oferecem
  uma ação explícita para reativá-lo. O modo avião continua separado.

Resultados e limites em [docs/VALIDATION.md](../VALIDATION.md).

## Novidades da alpha.16 — estados reais e contratos das APIs

- Rede acompanha o resultado final da ativação; VPN fica indisponível com a
  rede global desligada, e alterações de perfis atualizam a lista.
- Bluetooth usa o estado real dos adaptadores e preserva os adaptadores
  previamente desligados na restauração do modo avião.
- Áudio acompanha conexão/remoção de streams, sem esconder dispositivos que
  tenham o mesmo nome. Sliders voltam ao valor real após falhas ou limites.
- Energia só oferece perfis anunciados pelo daemon; mídia respeita capacidades
  de reprodução. Remoção segura usa a operação disponível no drive/volume.
- Corrigidos lançamentos de programas, classificação de erros GIO/D-Bus,
  ações de sessão e foco por teclado durante atualizações do menu.
- Versões de runtime, npm e pacote agora coincidem.

Limites e resultados da revisão estão em [docs/VALIDATION.md](../VALIDATION.md).
O modo avião guarda a restauração apenas durante a vida desta instância. Ao
restaurar múltiplos adaptadores com Blueman, sua API liga todos antes de o
applet desligar novamente os que estavam desligados; pode haver uma transição
breve nesses rádios. Não é um bloqueio rfkill persistente.

## Novidades da alpha.15 — dimensoes estaveis e selecao clara

A alpha.15 parte integralmente da alpha.14 e preserva TypeScript, Gettext,
servicos NetworkManager/Cvc/Blueman/CUPS/DDC, cores e densidade compacta.

- **Som:** o controle deslizante se expande ate a coluna de porcentagem,
  que permanece alinhada a direita; a mesma regra vale para brilho interno
  e monitores DDC/CI. Nao existem larguras rigidas para a faixa do slider.
- **Saidas de audio:** apenas o dispositivo padrao identificado pelo Cvc
  recebe a marca de selecionado; as demais linhas nao simulam selecao.
- **Wi-Fi:** redes protegidas nao conectadas mostram cadeado. Redes abertas
  nao mostram icone de +; a selecao continua na linha completa, com hover.
- **Navegacao:** a raiz, o corpo rolavel e as duas paginas reservam uma
  largura fixa por abertura; mudar de pagina nao recalcula essa largura.
  A altura do conteudo pode variar conforme dispositivos e secoes visiveis.
- **Sem alteracoes** nas prioridades do NetworkManager, servicos ou tema
  global. Instalacao e rollback continuam restritos ao applet.

**Limite:** testes automatizados nao renderizam o CSS com o Cinnamon real.
Confirmar alinhamentos e ausencia de movimento horizontal em LMDE 7.

## Novidades da alpha.14 — alinhamento, selecao e rolagem

Esta versao parte integralmente da **alpha.13**. As cores, os cartoes compactos,
servicos D-Bus/Cvc/CUPS/DDC, as preferencias e as traducoes anteriores foram
preservados. A instalacao permanece somente no perfil de usuario, com backup.

- **Saidas de audio:** a area do nome do dispositivo agora recebe espaco desde a
  primeira abertura. O applet consulta a saida ativa do Cvc antes de qualquer
  troca manual e oferece um seletor acessivel mesmo se o nome ainda nao chegou.
- **Selecao direta:** clicar sobre uma linha escolhe uma saida de audio ou
  conecta a uma rede Wi-Fi. Itens ja selecionados mostram marca de selecao sem
  botao redundante; Disconnect da Ethernet conectada permanece um botao
  explicito para evitar quedas acidentais. VPNs e dispositivos Bluetooth
  pareados tambem usam linhas acionaveis quando disponiveis.
- **Rolagem sem salto:** a barra vertical e sobreposta ao conteudo e estilizada
  de forma mais fina no proprio applet. Abrir listas deixa de retirar largura
  dos cartoes. Nenhum tema global e alterado.
- **Volume e brilho:** o percentual usa uma coluna curta alinhada a direita,
  deixando mais espaco para o slider. O brilho DDC/CI foi colocado junto de
  volume/brilho do notebook, antes da area de impressoras. Monitores de modelo
  identico ganham identificacao ordinal (por exemplo, T23i-30 · 1 e · 2).
- **Menos altura desnecessaria:** removido o cabecalho duplicado "Output devices"
  abaixo do proprio seletor de audio. A lista so expande sob demanda.

**Limites:** resultados verificados em testes automatizados com mocks, sem
sessao Cinnamon graficamente disponivel nesta entrega. As operacoes reais de
rede/Audio/DDC precisam ser verificadas pelo usuario, com acesso local e
backup preservado.

## O que mudou na alpha.13

Base: **alpha.12**, com snapshot original validado, preservando UUID, traducoes,
servicos existentes, cores e densidade dos cartoes.

- **Modo aviao:** terceiro cartao, diretamente abaixo de Rede; Bluetooth continua
  no segundo cartao. VPN segue opcional quando houver perfis configurados.
- **Bluetooth:** corrigido o caminho de objeto D-Bus do Blueman de
  `/org/blueman/applet` para **`/org/blueman/Applet`**. PowerManager controla
  energia do adaptador sem `sudo` se o Blueman estiver em execucao, e o
  gerenciador nativo continua disponivel para parear e remover pareamentos.
- **Audio:** o controle agora recupera as saidas fisicas existentes com
  `Cvc.MixerControl.get_sinks()/get_sources()` se `output-added` e `input-added`
  nao forem emitidos apos READY. Quando falta o mapeamento `MixerUIDevice`,
  utiliza a stream real como fallback, sem inventar dispositivos. Mantem
  apenas uma saida visualmente selecionada.
- **Seletor de saida:** permanece **dentro do menu inicial**; nao mostra mais
  cabecalho `Output devices` vazio quando recolhido e fecha ao sair do popup.
  As saidas reais listadas permitem selecionar alto-falantes, HDMI e fones.
- **Volume:** largura do slider limitada conforme a largura do popup, reservando
  espaco para o percentual e preservando as cores herdadas do tema.
- **Secundarios:** Impressoras, Removiveis e Monitores externos agora aparecem
  em um grupo coeso, sem tantos separadores; cada item continua disponivel
  somente quando o respectivo servico/dispositivo existe.
- **Brilho:** ao clicar em **Monitores externos**, abre sliders individuais por
  monitor **na propria tela inicial**, sem entrar em outra pagina. Fechar o menu
  recolhe os sliders. DDC/CI permanece assincrono, sem instalacao de `ddcutil`
  ou alteracao de permissoes de dispositivos.

**Importante:** Cvc/GJS, Blueman e DDC/CI precisam de validacao no Cinnamon
real. Nao desligue a conectividade remotamente nem ajuste DDC/CI em um ambiente
critico sem poder reverter. Esta alpha nao muda configuracoes do sistema durante
sua instalacao; as acoes do popup podem modificar rede, Bluetooth, audio e
brilho apenas quando acionadas pelo usuario.

## O que mudou na alpha.12

Base: **alpha.11**; mantidos TypeScript, três idiomas, cartões compactos,
cores do tema, preferências existentes e restaurabilidade do instalador.

- **Modo avião:** cartão abaixo de Bluetooth. Liga/desliga a rede global via
  NetworkManager e a energia Bluetooth via Blueman, preservando os estados
  anteriores para restauração *enquanto esta instância do applet estiver ativa*.
  O modo avião não modifica a prioridade das conexões. Se o Bluetooth estiver
  ligado e a integração de energia for indisponível, a ativação é recusada,
  em vez de afirmar falsamente que todos os rádios foram desligados.
  **Atenção:** ativações e restaurações não são persistidas entre recarregamentos
  do applet, reinício da sessão ou falhas dos serviços. Não é uma substituição
  completa do rfkill global; dispositivos fora de NM/Blueman não são controlados.
- **VPN:** cartão oculto quando não houver perfil VPN/WireGuard configurado;
  volta automaticamente quando um perfil é criado. Ativos no painel mantidos.
- **Sinais e microfone:** cinco faixas de intensidade para ícones Wi-Fi;
  indicador do microfone no painel agrupado aparece **desmutado/ativo** e
  desaparece quando a entrada está no mudo. O cartão de Microfone no menu
  permanece disponível para reativá-lo.
- **Impressoras:** consulta assíncrona da fila de trabalhos pendentes usando
  `lpstat -W not-completed -o`, sob demanda, e abertura do `system-config-printer`.
  Se apenas o gerenciador estiver instalado, o atalho continua disponível e a
  ausência de leitura da fila é informada sem simular uma fila vazia.
- **Brilho DDC/CI:** se o `ddcutil` estiver no PATH e o monitor suportar VCP 0x10,
  detecta monitores externos, lê o brilho real e exibe sliders individuais.
  Detecção somente quando o menu é aberto, com cache temporal; ajustes são
  assíncronos e com debounce por barramento para evitar saturar o I2C.
  Requer permissões do usuário aos barramentos I2C e pode competir com applets
  DDC/CI que consultem os mesmos monitores. Não instala pacotes ou altera permissões.
- **Dispositivos removíveis:** amplia as informações para unidades conectadas
  ainda não montadas, com ação de montagem nativa, além de ejeção/desmontagem
  segura para volumes montados. Omite discos internos e tenta incluir
  montagens portáteis MTP/GPhoto/AFC quando apresentadas por GVfs.
- **Mídia:** controles Play/Pause, Anterior/Próxima e título/artista via MPRIS2
  apenas enquanto um reprodutor anuncia sessão ativa. Sem polling; capa/thumbnail opcional fornecida pelo reprodutor.
- **Preferências:** opções para mostrar/ocultar os novos módulos, mantendo
  configurações existentes e o mesmo UUID. As novas integrações são opcionais.

**Estado de validação:** compila e passa testes com interfaces simuladas, mas
serviços reais e aparência no Cinnamon 6.6.9 ainda precisam de teste. Mantenha
os applets originais até concluir a avaliação.

## Histórico — alpha.11


Atualização de UX **e funcionalidades existentes**, partindo integralmente da
alpha.10.2, sem adicionar impressoras, mídia/MPRIS ou novos módulos.

- **Ações rápidas de Rede e Bluetooth:** clique na área principal do cartão
  para ligar/desligar; clique na **seta** para abrir os detalhes. Quando o
  controle não estiver disponível, a seta ainda abre o módulo para diagnóstico
  e acesso a configurações.
- **Rede:** o botão principal liga/desliga **toda a rede gerenciada pelo
  NetworkManager** (`Enable(bool)`), portanto **Ethernet e Wi-Fi podem perder
  conectividade ao desligar**. O applet não altera prioridades, rotas ou seleção
  de conexão primária. Na página de Rede existe um interruptor separado para
  ligar/desligar apenas o rádio Wi-Fi. O resumo permanece simples: a conexão
  primária indicada pelo NetworkManager.
- **Wi-Fi protegido:** o NetworkManager completa os dados da nova conexão
  a partir do ponto de acesso; o **agente de autenticação já ativo no Cinnamon**
  solicita senhas quando necessário. O Control Center não coleta nem armazena
  senhas. Redes empresariais sem perfil salvo continuam direcionadas às
  Configurações de Rede. Cancelamento de uma caixa de autenticação deixa de
  gerar alerta genérico, e falhas recebidas são descritas por contexto.
  Atenção: a detecção de senha incorreta depois do início da ativação precisa
  de validação e possíveis ajustes com hardware real; o resultado assíncrono
  inicial do libnm **não é garantia** de conectividade final.
- **Bluetooth:** energia por meio de `org.blueman.Applet.PowerManager` na sessão,
  como o gerenciador Blueman, sem `sudo` e sem alterar diretamente as
  propriedades de adaptadores BlueZ. A página interna mostra dispositivos já
  pareados e permite conectar/desconectar; **parear ou remover pareamento**
  continua no Blueman Manager, responsável pelos diálogos e pelo agente de
  confirmação. Quando o serviço Blueman não está disponível, desabilita-se
  apenas a ação rápida e permanece a opção de abrir o gerenciador.
- **Áudio:** identifica o dispositivo de saída ativo junto do controle de
  volume e permite escolher outra saída no próprio popup, sem navegação
  obrigatória para uma página separada.
- **Luz noturna:** distingue *Desligado*, *Agendado*, *Ativo agora* e *Pausado
  até amanhã* lendo as propriedades do daemon Color do Cinnamon. Sem daemon,
  usa um estado mais simples, sem afirmar que o filtro está ativo agora.
- **Interface:** mantém as cores, a altura compacta dos cartões, ícones à
  esquerda e largura adaptativa da alpha.10.2. Os cartões divididos têm ações
  e acessibilidade distintas; operações assíncronas exibem estado ocupadas e
  bloqueiam acionamentos repetidos.

**Escopo da validação:** TypeScript, testes simulados e instalação/rollback
isolados. Ainda não atesta Bluetooth, novas redes Wi-Fi protegidas, popups de
senha, áudio real nem aparência final no Cinnamon do usuário.

## O que mudou na alpha.10.2

- **Personalização visível no cabeçalho:** os três pontos foram substituídos pelo
  ícone `configure_toolbars` (controles deslizantes), como no tema de ícones
  apresentado. Quando esse nome não existir, o applet procura alternativas do
  tema em vez de confundir o botão com a engrenagem de configurações do sistema.
  Um fundo sutil identifica a área clicável mesmo sem hover.
- **Cartões compactos no modo automático:** a altura padrão volta aos 56 px da
  alpha.9, sem alterar o alinhamento horizontal da alpha.10.1, seus destaques
  de cor ou a largura responsiva. Antes, uma tela com 800 px de altura ou mais
  ativava automaticamente cartões de 84 px.
- **Modo Alto preservado:** quem escolher explicitamente *Alto* nas preferências
  continuará com blocos mais espaçados. O modo *Automático* escolhe largura
  conforme o monitor, mas não aumenta a altura dos cartões.
- As integrações de sistema, os idiomas, as preferências existentes e os demais
  controles permanecem iguais aos da alpha.10.1.

## O que mudou na alpha.10.1 (histórico)

- **Posição dos ícones e textos restaurada à alpha.9:** nos seis blocos da tela
  principal, o ícone fica à esquerda do título e subtítulo, sempre centralizados
  verticalmente, independentemente do layout automático, alto ou compacto.
- **Alpha.10 preservada como base:** mesmas regras de largura responsiva, opções de
  densidade (alto/compacto), altura dos blocos, cores do tema, realces e serviços.
  O modo alto continua alterando a altura/espaçamento, mas não empilha os ícones.
- **Configurações/idiomas:** textos de Alto/Compacto agora descrevem o espaçamento,
  não uma posição dos ícones que deixou de existir. Preferências preservadas.
- **Teste de regressão:** cobre alinhamento, limites do texto e densidade nos dois layouts.

## O que mudou na alpha.10 (histórico)

Proporção, responsividade e cores, a partir de uma captura em monitor de mesa:

- **Layout dos blocos (Configurações → Aparência → Layout dos blocos):** *Automático* (padrão), *Alto* ou *Compacto*. Na alpha.10 original, o layout alto empilhava o ícone acima dos textos (revertido na alpha.10.1); agora ambos mantêm o ícone à esquerda. Até a alpha.10.1, *Automático* selecionava blocos altos em telas com 800 px ou mais; isso foi corrigido na alpha.10.2.
- **Largura responsiva:** no layout alto, cerca de 19% da largura do monitor (mín. 350, máx. 390 px); no compacto, 25% (mín. 380, máx. 400 px). Antes era fixa em 400 px. Monitores estreitos continuam limitados ao espaço disponível.
- **Cabeçalho com título:** "Controles rápidos" volta à home, com bateria (quando existe) e o menu de opções à direita. Em desktops sem bateria, a faixa do topo não fica mais vazia.
- **Cor como tinta, não como bloco branco:** o bloco ligado recebe um fundo suave na cor de destaque (16%), o emblema usa a cor cheia e a linha de rede ativa recebe a mesma tinta. A cor do tema só é usada se tiver matiz; um tema com slider branco ou cinza não distingue ligado de desligado, então entra a **cor personalizada** (azul por padrão). Quando a cor vem dessa configuração, o preenchimento dos sliders também a usa. *Neutro (sem destaque)* continua disponível.

## O que mudou na alpha.9

Segunda rodada de correções, a partir de novas capturas em um Cinnamon real:

- **Botões Conectar/Desconectar:** só a rede conectada mostrava o texto; nas demais o botão ficava vazio, embora o estado dos widgets fosse idêntico (a falha era de pintura). O texto agora é o próprio `label` do `St.Button` (caminho usado pelos diálogos do Cinnamon) em vez de um `St.Label` aninhado, com cor explícita lida do tema e nome acessível preservado.
- **Ícone da bateria dinâmico:** usa o `IconName` do UPower (nível de 10 em 10 e variante em carga); sem ele, calcula `battery-level-N[-charging]-symbolic` pela porcentagem.
- **Porcentagem alinhada ao ícone:** o texto ficava cerca de 3 px acima do centro do ícone; compensado no CSS.
- **Hover dos tiles de alternância:** o botão principal tinha cantos arredondados também do lado da seta, formando dois "pills". Os cantos internos agora são retos e cada metade é preenchida por inteiro.
- **Cor do texto secundário consistente:** subtítulos criados depois da leitura do tema (como o das redes encontradas) recebiam a cor neutra de reserva; agora recebem a cor do tema na criação.

## O que mudou na alpha.8

Correções a partir de capturas de tela da alpha.7 em um Cinnamon real:

- **Setas dos tiles de alternância** (Não perturbe, Microfone, Luz noturna) ficavam coladas no topo, fora do tile: o botão agora preenche a altura (`y_expand`), com o divisor visível.
- **Títulos cortados** ("Não per…", "Microfo…"): orçamento de largura recalculado (emblema de 30 px, paddings menores) e popup até 400 px; a margem lateral sobrando foi eliminada.
- **Bateria com ícone** ao lado da porcentagem.
- **Textos secundários sem cor "suja":** a opacidade de ator em texto gerava franjas azuladas/beges. Agora o texto secundário usa a cor de texto do tema com 68% de alpha (com `.cc-dim` neutro como reserva). Ícones continuam atenuados por opacidade.
- **Botões de ação vazios** na lista de redes ("Conectar"/"Desconectar" sumiam): o rótulo combinava `x_expand=false` com `max-width` (padrão que não desenhava no menu real). Agora expande como os títulos dos tiles, sem `max-width`; o mesmo vale para status e para a linha de dispositivos removíveis.
- **Sliders com o mesmo comprimento:** a linha sem chevron de dispositivo (brilho) reserva o espaço dele.
- **Estado ativo mais claro:** o item de menu selecionado do Mint-Y é cinza, por isso o destaque não aparecia. A cor de destaque agora vem do slider do tema, com glifo preto ou branco conforme a luminância, para o ícone continuar legível.
- **Nova opção Aparência → Destaque dos itens ativos:** *Cor do tema* (padrão), *Cor personalizada* (seletor de cor) ou *Neutro (sem destaque)*.

## O que mudou na alpha.7

Revisão **visual e de hierarquia**, sem novos serviços nem operações privilegiadas:

- **Estado ligado/desligado legível:** cada cartão tem um emblema redondo para o ícone. Quando ligado, o emblema usa a cor de destaque do **tema Cinnamon ativo** (na alpha.8: a cor ativa do slider do tema, lida a cada abertura do menu). Se o tema não a fornecer, vale o reforço neutro do stylesheet. Nenhuma paleta própria por padrão.
- **Cartões horizontais** (emblema + título + subtítulo, 56 px) em vez de empilhados: home mais baixa e mais fácil de varrer.
- **Semântica visível:** cartões de alternância têm um divisor antes do chevron (clique = alterna, chevron = detalhes); cartões de navegação têm o chevron dentro e navegam inteiros.
- **Tipografia com um só nível de negrito** (títulos de cartão, linha e página). Textos secundários são menores e atenuados por opacidade, sem competir com os títulos.
- **Sliders em uma linha:** botão de mudo, slider, porcentagem e, quando existe, um chevron para a página de dispositivos (o nome do dispositivo fica no nome acessível do chevron e na própria página). Título e chip com borda removidos; a trilha do slider fica mais grossa (`-slider-height`, `-slider-handle-radius`) quando o tema respeita essas propriedades.
- **Cabeçalho da home enxuto:** sem o título "Controles rápidos"; bateria à esquerda e um ícone de opções (⋮) à direita. Ele deixou de ser uma engrenagem para não ser confundido com o botão **Configurações** do rodapé, que abre o cinnamon-settings. Páginas internas mantêm Voltar + título.
- **Menos tipos de contêiner e uma escala curta:** superfícies 0.10 / 0.16 / 0.22, raios 14 / 10 / 8 / 16 px, espaçamentos 4 / 8 / 12 / 16. Bordas só no divisor dos cartões de alternância; ações de linha e status deixaram de ter caixas com borda.
- **Dispositivos removíveis:** com um único dispositivo, a linha mostra o nome em vez de apenas a contagem.

O ícone de personalização do cabeçalho continua abrindo as preferências do **Control Center**;
configurações do módulo ficam em um item com nome próprio. Os atalhos de sessão
continuam exclusivos da página inicial, e o botão Voltar mantém o foco no menu.

Para atualizar ou restaurar, siga a seção abaixo. A partir da alpha.46, remover
instâncias pelo gerenciador pode apagar suas preferências individuais. O instalador
verifica e faz backup dos arquivos e configurações presentes; não altera os painéis
ou os demais applets automaticamente.

