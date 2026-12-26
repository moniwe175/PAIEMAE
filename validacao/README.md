# Validação local de atendimentos

Use Node 24 e execute `npm run validar` na pasta PAIEMAE. Abra http://127.0.0.1:3000/ no mesmo navegador. A porta precisa estar livre. O comando normal `npm run dev` abre o aplicativo conectado ao Supabase e não deve ser usado para estes testes.

Este ambiente tem agenda e pacientes de exemplo próprios. Não use dados, fotos ou assinaturas reais. O banco de teste (IndexedDB) fica no perfil atual do navegador. A opção Restaurar exemplos apaga os testes deste ambiente e repõe a agenda de hoje. Os dados não são transferidos para o site.

## Roteiro sugerido

1. Na agenda, selecione Clara às 09h. Anote o código e clique em Abrir como paciente. Use a aba aberta no mesmo navegador. Há duas perguntas específicas, uma para cada serviço. Leia e assine o contrato de teste, assine o pré-atendimento e envie.
2. Volte à agenda às 10h. Confira as respostas e assine como profissional. Complete a anamnese. O pré-atendimento não substitui as assinaturas das fichas. Às 09h, depois da anamnese de laser e do início da visita, registre os parâmetros para finalizar.
3. Selecione Lívia às 11h30. Inicie e finalize a massagem com evolução e assinatura. Confira o saldo no prontuário. Agende outra sessão escolhendo o mesmo pacote para reaproveitar a documentação válida.
4. Em Serviços, reduza o prazo de massagem para 7 dias. Confira a revisão exigida na próxima sessão. Use Registrar mudança de saúde para testar uma revisão antecipada. Rita começa com uma ficha vencida. A liberação excepcional é restrita à simulação de Evelyn em visitas avulsas.
5. No prontuário, filtre o histórico, confira o resumo de um registro e acrescente um adendo. Para comparar imagens, adicione duas imagens fictícias com o mesmo enquadramento. Em Simular perfil, selecione Recepção para conferir a visualização de pendências.
6. Em WhatsApp, configure a antecedência, desative os avisos de um paciente e simule um lembrete. A fila é local e só roda enquanto o simulador está aberto. Links expiram após 24 horas. Um novo link substitui o anterior.

## Limites

Prazos e exigências são hipóteses editáveis para validação. O seletor de perfil, o código, o link e a assinatura simulam a experiência, sem autenticação real ou certificação. O resumo SHA-256 permite comparar o conteúdo localmente. Não há envio por WhatsApp, verificação de identidade externa ou acesso entre dispositivos.

Execute `node --test validacao/fluxo.test.mjs` para validar as regras sem navegador.
