\# Agenda, retorno e risco de churn

Registro das regras da tela **Pacientes** e da integração com a **Agenda**, em 12/12/2026.

## Situação atual

| Item | Situação |
| --- | --- |
| Prazos das depilações | Confirmados no catálogo. Os cinco serviços estão com 30 dias. |
| Cards ligados à lista e risco por serviço | Implementados na prévia local. A publicação na Vercel está pendente. |
| Risco baseado na frequência de pacotes fixos | Regra definida para frequência semanal e quinzenal. Implementação pendente. |

## Como decidir quem chamar

1. Em **Pacientes**, selecione **30, 60 ou 90 dias**. A tela começa com 60 dias e exibe as datas de início e fim.
2. Abra **Quem chamar**. Para cada cliente, confira qual serviço está atrasado, há quantos dias e se falta agendar.
3. Abra **Já têm horário** para conferir as clientes que já marcaram todos os retornos atrasados do período.
4. Use **Todos os atrasos** para incluir as pendências mais antigas. O perfil mostra o detalhe de todos os serviços com prazo aplicável.

**Exemplo.** Uma cliente fez depilação em 07/11, com prazo de 30 dias. O retorno era esperado em 07/12. Em 12/12, ela está 5 dias atrasada. Mesmo com uma massagem marcada, ela aparece em **Quem chamar** pela depilação. Se marcar a depilação para 15/12 e essa for sua única pendência, passa para **Já têm horário**. Quando a nova sessão for finalizada, começa outro prazo.

## Agenda, horário e histórico

- A Agenda registra o serviço, a data, o horário, o status e, quando aplicável, o vínculo com o pacote da cliente.
- Em **Pacientes → Perfil do Paciente**, o **Histórico de Atendimentos** mostra as sessões finalizadas com data, horário e serviço. Esse histórico alimenta a última visita e o intervalo médio.
- Um agendamento futuro indica que existe um retorno marcado. A data da última sessão só avança quando um atendimento é finalizado. Faltas e cancelamentos ficam fora da contagem de sessões concluídas.
- O prazo de retorno é contado em **dias corridos**, pelo calendário da clínica em São Paulo. Ao verificar o retorno do mesmo serviço, a tela considera os horários de hoje a partir do minuto da consulta à Agenda.

### Intervalo médio entre visitas

O sistema ordena as sessões finalizadas da cliente, calcula os dias entre cada par de sessões consecutivas e mostra a média arredondada. Se os intervalos foram de 7 e 14 dias, a média exibida é de **11 dias**. Uma única sessão ainda não produz um intervalo.

O intervalo médio descreve o histórico geral da cliente. O prazo configurado por serviço define quando o retorno daquele serviço é esperado.

## Retorno por serviço

Em **Serviços → Editar serviço**, o campo **Prazo de retorno (dias)** é configurado no cadastro de cada serviço. Um campo em branco deixa o serviço fora da avaliação de atraso.

1. Para cada serviço ativo com prazo, o sistema encontra a última sessão finalizada daquele serviço.
2. Soma o prazo à data da sessão. No próprio dia previsto, o retorno ainda está no prazo. O atraso começa no dia seguinte.
3. Se houver atraso, procura o próximo agendamento da mesma cliente para o mesmo serviço e exibe a situação correspondente.
4. O card com o botão **Quem chamar** e o filtro geral **Todos os atrasos** usam o mesmo cálculo de atraso. Cada cliente aparece uma vez na lista, mesmo quando tem mais de um serviço atrasado. Na lista e no perfil, cada serviço atrasado aparece com os dias de atraso e a próxima data marcada, quando houver.

| Situação | Como aparece |
| --- | --- |
| Data prevista ainda não passou | Dentro do prazo ou retorno previsto para hoje |
| Data prevista passou e existe outra sessão marcada | Atrasado, com retorno agendado |
| Data prevista passou e falta sessão marcada | Atrasado, falta agendar retorno |

### Depilações configuradas

Todos os serviços abaixo estão com **30 dias** no catálogo.

- Depilação de Buço
- Depilação de Sobrancelhas na Linha
- Depilação de Virilha cavada
- Depilação Masculina - Axilas
- Depilação Masculina - Peitoral +Abdômen

## Massagens fixas e pacotes

Na Agenda, **Repetir → Sim** permite escolher a frequência e até quando repetir. Hoje a Agenda gera as datas e identifica os agendamentos como fixos. O intervalo escolhido ainda precisa ser gravado explicitamente para calcular o risco por pacote.

### Regra combinada para implementação

| Frequência do pacote | Intervalo planejado | Alerta após a última sessão finalizada do pacote |
| --- | --- | --- |
| Toda semana | 7 dias | Ao completar 30 dias sem concluir uma sessão |
| Semana sim, semana não | 14 dias | Ao completar 60 dias sem concluir uma sessão |

- Avaliar pacotes ativos com sessões restantes. Para uma cliente com mais de um pacote, avaliar cada pacote separadamente.
- Usar a última sessão finalizada **vinculada ao próprio pacote**. Uma massagem avulsa, uma sessão de outro pacote, uma falta ou um cancelamento não reinicia a contagem.
- Se houver atraso, mostrar se existe uma próxima sessão agendada **no mesmo pacote**. Isso ajuda a decidir quem precisa receber contato para marcar o retorno.
- Gravar a frequência nos novos agendamentos fixos. Para pacotes antigos, confirmar a frequência quando o histórico de datas for insuficiente para identificar o padrão.
- A regra para as demais frequências e para pacotes sem nenhuma sessão finalizada ainda precisa ser definida.

## Os seis cards e a lista de pacientes

Na prévia local, cada card abre a lista com os pacientes que compõem seu indicador. No gráfico de origem, cada canal abre seu próprio grupo. Em **Novos vs. Recorrentes**, cada grupo pode ser aberto separadamente.

| Card | Regra |
| --- | --- |
| **1. Retorno no período** | Entre os atendidos na janela, quantos tiveram pelo menos duas sessões finalizadas dentro dela. |
| **2. Clientes com retorno atrasado sem horário** | O número principal conta clientes com pelo menos um serviço vencido no período e sem próxima sessão marcada para esse serviço. Cada cliente conta uma vez. |
| **3. Clientes fidelizados** | Entre os atendidos no período, quem tem três ou mais sessões finalizadas em todo o histórico e nenhum serviço em atraso, inclusive atrasos antigos. |
| **4. Retorno já agendado** | Entre os atendidos no período, quantos têm agendamento para qualquer serviço de hoje em diante. O cálculo inclui horários de hoje que já passaram se ainda constarem como agendados. |
| **5. Origem dos clientes** | Distribuição dos clientes atendidos no período por canal de aquisição. |
| **6. Novos vs. Recorrentes** | Entre os atendidos na janela, novos fizeram a primeira visita nesse período. Recorrentes já tinham visita finalizada antes do início da janela. Os valores exibidos vêm dos atendimentos finalizados registrados na Agenda. |

### O que muda ao trocar o período

- **Cards 1, 3, 4, 5 e 6** usam a data da sessão finalizada. Os últimos 30 dias incluem hoje e os 29 dias anteriores.
- **Card 2** usa a data prevista de retorno. Entram apenas os serviços ainda em atraso cujo prazo venceu entre o início do período e ontem. Uma cliente pode aparecer aqui mesmo que a última sessão tenha ocorrido antes do período selecionado.
- **Lista** — ao trocar o período na lista geral, aparecem os pacientes atendidos na janela escolhida. Se um grupo de um card estiver aberto, a lista recalcula esse grupo. Se estiver em **Todos os atrasos**, trocar o período restringe a lista aos prazos vencidos naquela janela.

O seletor mantém o prazo definido no cadastro de cada serviço. Os números podem se repetir quando a janela maior não acrescenta pacientes que atendam aos critérios.

## Onde validar

- [Prévia local de Serviços](http://127.0.0.1:3000/services) para conferir o campo de prazo.
- [Prévia local de Pacientes](http://127.0.0.1:3000/pacientes) para conferir os cards, a lista filtrada e o histórico.
- [Prévia local da Agenda](http://127.0.0.1:3000/agenda) para conferir o serviço, o vínculo com pacote e as próximas sessões.
