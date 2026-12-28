# Auditoria preventiva — bloco 3: vídeo, brilho e energia

Data: 2026-10-24. Versão resultante: 0.1.0-alpha.102.

Escopo: monitores/projeção, brilho nativo, DDC/CI, iluminação do teclado,
baterias e perfis de energia. Inclui contratos, capacidades, concorrência,
persistência na recarga, foco, estados vazios e ciclo de vida desses módulos.
Os blocos restantes continuam em rodadas próprias; esta rodada não declara
concluídos os 17 pontos da auditoria geral.

## Problemas confirmados e corrigidos

| Problema | Correção |
|---|---|
| Um gesto de brilho iniciado antes da troca do daemon ou teclado podia atingir o destino novo. | UI captura o alvo anunciado; serviço revalida proxy/owner em cada ação e antes de enviar a fila. Leituras e escritas pertencem ao escopo desse destino. |
| Remover um teclado mantinha o alvo operável enquanto a enumeração estava pendente; o nível memorizado também atravessava a substituição do UPower. | Invalidar imediatamente o dispositivo removido e seu nível lembrado; limpar lembranças na troca do owner. Remover outro teclado preserva o selecionado. |
| O máximo arbitrário de 65.535 rejeitava teclados válidos. | Aceitar o intervalo positivo int32 anunciado pela API, até 2.147.483.647, sem criar uma lista de todos os níveis. |
| Trocar um monitor por outro do mesmo modelo/barramento DDC herdava a confirmação de brilho e aceitava gestos antigos. | Usar a identificação anunciada pelo detect, renovar o objeto quando ela muda e vincular a UI ao objeto confirmado. |
| Mudança física de monitores podia deixar valores enfileirados para um barramento reutilizado. | Invalidar alvos, leituras e debounce na mudança de topologia; agrupar notificações e redescobrir após terminar o comando em andamento. |
| DDC substituía 0 pelo nível 1 e mantinha erro após uma tentativa bem-sucedida. | Respeitar 0..máximo anunciado e limpar erro no sucesso ou retirada do alvo. O piso preexistente do brilho nativo permanece. |
| A página de monitores apresentava um slider de 0% antes de confirmar suporte ao brilho. | Usar a mesma guarda da principal: leitura confirmada e máximo positivo. Informações físicas e configurações do Cinnamon continuam acessíveis. |
| Remover um slider DDC ou trocar o teclado de uma escala contínua para poucos níveis deixava foco em um ator oculto/destruído. | Transferir foco antes da retirada e encerrar o gesto, preservando navegação por teclado. |
| Porcentagens inválidas da bateria viravam 0%/100%; um limite ativo podia ser apresentado como atingido sem a carga correspondente. | Não inventar porcentagem; validar o limiar de cada bateria. No resumo composto, exigir que todas as baterias presentes tenham atingido seus próprios limites anunciados. |
| Retirar uma bateria durante a alteração do limite mantinha a operação ocupada; resposta antiga podia interferir na próxima bateria. | Escopo por dispositivo e cancelamento imediato, sem concluir outra operação nem mostrar falha antiga por remoção. |
| Retirar o perfil solicitado deixava a alteração pendente. A classificação de API ausente aceitava nomes de erro parecidos. | Cancelar a escrita quando a capacidade desaparece, revalidar owner e usar códigos exatos para permitir fallback. Negação/timeout não significam API ausente. |

Não foram criados controladores, serviços, preferências ou dependências novos.
Limite de carga continua oculto quando o serviço instalado não anuncia o contrato
exigido. Não houve atualização do UPower ou sondagem por gravação.

## Cobertura repetível

| Frente | Casos |
|---|---|
| Tela nativa | Ausente em desktops, percentual inválido, passos nativos, serialização, mudança externa durante escrita, owner perdido/trocado e gesto anterior ao redraw. |
| Teclado | Ausência, enumeração moderna e fallback antigo, múltiplos dispositivos, 3 níveis, grandes escalas, remoção, retorno, owner novo, respostas atrasadas, toggle e foco ao mudar escala. |
| DDC | Zero/máximo, capacidade não confirmada, falha e retry, identidade nova no mesmo bus, leituras antigas, invalidação durante debounce/escrita, notificações duplicadas e finalização. |
| Monitores | Estado físico independente de DDC, primário, escala, inativo, modos suportados, encaminhamento às configurações e atalho nativo. Contrato síncrono de switch_config conferido no Muffin; nenhum modo físico foi alterado. |
| Baterias | 0..100 em todos os estados, 99% carregando, UPS, níveis aproximados, valores inválidos, múltiplas baterias, limites por dispositivo, capacidades ausentes e remoção durante operação. |
| Perfis | Endpoints moderno/antigo, propriedades ausentes, negação, erro parecido com UnknownMethod, troca de owner, perfil retirado e resposta antiga. |
| UI e lifecycle | Alvo antes do redraw, foco, arraste, redução de escala, nenhum controle, externo único horizontal e quatro externos em duas páginas de dois. Preferências e estados preservados na instalação. |

Novos testes permanentes: 12 cenários em `power-audit.test.cjs`, dez em
`display-ddc-audit.test.cjs`, cinco em `power-mode-audit.test.cjs` e sete em
`video-power-ui.test.cjs`: 34 cenários JavaScript. O novo verificador nativo
`tests/native/video_power.py` tem seis testes offline.

## Execução e evidências

- `npm run check`: TypeScript/build aprovados, 45 arquivos JavaScript aprovados,
  45 testes Python executados, 42 aprovados e três ignorados.
- Regressões antes/depois em `verification/alpha102/`: logs power,
  power-identity, power-mode, display-ddc e ui. Os defeitos foram reproduzidos
  com serviços/dispositivos simulados; não com reinício dos serviços reais.
- Verificador independente de UPower, PowerProfiles, Cinnamon Power e Muffin:
  22 checks aprovados com o menu aberto, um skip de brilho DDC físico. Com o
  menu fechado, 21 aprovados e dois skips. Nenhuma divergência final.
- A primeira versão do verificador confundiu cache de brilho do menu fechado
  com estado atual do hardware. O valor é relido na abertura; isso foi conferido
  com menu aberto. O verificador agora explicita esse skip, coberto por teste.
- Cinco capturas nativas: brilho nativo + externo, um externo na subpágina,
  quatro externos em duas páginas a 320px e ausência de controles. Limites dos
  atores e paginação aprovados; capturas inspecionadas. Dois casos de recuperação
  de foco aprovados com atores reais e capacidades fictícias.
- Fixtures bloquearam métodos de escrita. Foram removidas e o estado de abertura,
  página e capacidades restaurado; não houve mudança de escala/tema do desktop.
- Os 29 nomes de ícones de bateria usados, inclusive carga em 99%, existem no
  tema instalado; ícones do serviço e cabeçalho coincidem.
- Rechecagem das fases anteriores: rede 19 checks aprovados/um skip, mídia/áudio
  15 aprovados/um skip por ausência de player. Sem comandos a esses serviços.
- Alpha.102 instalada/recarregada: 17 arquivos e catálogos conferidos,
  preferências byte a byte idênticas, painel/instâncias/layout de monitores e
  estados iniciais preservados. Sem novos erros JS/críticos.
- Backup anterior: `~/.local/state/control-center/backups/20261024-130033-6ee0cbd3`.

Evidências principais: `check.log`, `native-before.json`, `native-open.json`,
`native-after.json`, `layout-native.json`, cinco PNGs, `final-install.json`,
`final-check-output.json` e `final-session.log`, na pasta de verificação da versão.

Durante a verificação posterior à instalação, a leitura do brilho passou de
30% para 35%. Os testes não enviaram alterações de brilho ao hardware. A variação
está registrada, sem atribuição de causa e sem restaurar à força um valor antigo.

## Limites

Nesta máquina há uma tela interna e teclado de três níveis. Não havia monitor
DDC físico confirmado. Múltiplos monitores/teclados, UPS, remoções, falhas e
reinícios de serviço foram simulados. Não se gravaram brilho, perfis, limites
de carga ou configurações de monitores reais; suspensão e uso prolongado não
foram provocados. Orca e escala 2 reais não foram exercitados.

Um setvcp já enviado não pode ser desfeito pela central. A proteção impede novos
envios pendentes após a invalidação; não garante a identidade física quando o
hardware não anuncia identificador distinto e não há evento de topologia.
O ddcutil já verifica setvcp por padrão, sem leitura duplicada acrescentada aqui.
Não há promessa de RGB genérico: só capacidades anunciadas pelos serviços existentes.

## Contratos primários

- [UPower: descoberta e eventos](https://upower.freedesktop.org/docs/UPower.html).
- [UPower: iluminação de teclado](https://upower.freedesktop.org/docs/KbdBacklight.html).
- [UPower: bateria e limites](https://upower.freedesktop.org/docs/Device.html).
- [PowerProfiles: propriedades e perfis anunciados](https://upower.pages.freedesktop.org/power-profiles-daemon/gdbus-org.freedesktop.UPower.PowerProfiles.html).
- [ddcutil: setvcp e verificação padrão](https://www.ddcutil.com/command_setvcp/).
- [Muffin: configuração de monitores](https://github.com/linuxmint/muffin/blob/master/src/backends/meta-monitor-manager.c).
