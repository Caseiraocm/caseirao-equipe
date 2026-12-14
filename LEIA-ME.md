# Preparação da NFC-e do Caseirão Burger

Este pacote complementa a migração fiscal já preparada para o Supabase. Comece pela conferência do cardápio com o contador e pelo fluxo de teste. O CSV de coleta contém os 41 registros ativos consultados em 14/12/2026, incluindo os esgotados. Os códigos fiscais estão em branco para preenchimento pelo contador. O Combo Caseirão de R$ 37,00 é o preço normal confirmado. O registro paralelo está sinalizado para revisão do vínculo antes da importação. As descrições ausentes estão marcadas. Enquanto houver pendências, use o CSV para coleta e revisão.

## Dados a confirmar com o contador

- Emitente: conferir CNPJ, inscrição estadual, razão social, endereço fiscal e regime tributário vigentes.
- Emissão no Piauí: confirmar credenciamento e ambiente de homologação, compatibilidade do certificado digital já disponível, ID do CSC e CSC quando exigidos pela integração, além da série e numeração inicial conforme o histórico do emitente.
- Produtos: completar a classificação por item e operação. Confirmar NCM, CFOP, CSOSN, origem e CEST quando aplicável, além dos demais campos tributários exigidos no leiaute vigente. Campo em branco significa pendência até o contador confirmar se cabe preenchimento ou se é inaplicável.
- Vendas: confirmar como declarar combos, adicionais, descontos, entrega e cada forma de pagamento. No Cartão Caseirão, confirmar o tratamento da venda a prazo e de eventual acréscimo. Confirmar o momento de emissão para balcão, retirada e entrega antes de escolher o gatilho na Central.
- Enviar a planilha com o mapeamento aprovado. Configurar os segredos do certificado e do CSC em local próprio do backend ou do emissor escolhido.

## Como acoplar ao sistema

1. Exportar o cadastro ativo do cardápio e cruzar pelo ID existente do produto. Usar o nome apenas para conferência. Cadastrar bebidas e variantes separadamente quando tiverem IDs próprios.
2. Vincular o pedido a uma referência fiscal estável, com os itens, quantidades, descontos, frete, pagamentos e valores do momento da venda. Validar o total e as pendências fiscais antes de montar a solicitação.
3. Testar o backend com resposta simulada. O resultado deve distinguir pendência, autorização, rejeição, retorno incerto e cancelamento. Para retorno incerto, consultar o emissor pela referência antes de reenviar.
4. Conectar ao emissor escolhido em homologação. Testar autorização, consulta, rejeição e cancelamento e conferir XML, protocolo e DANFE NFC-e. Ativar produção só após validar o fluxo e as regras com o contador.

A migração original cobre NCM, CFOP, CSOSN e CEST no cadastro por produto. Origem e regras que variem por operação exigem complementar o modelo antes de importar a planilha. Esta etapa prepara a coleta e os testes. Ela não altera a Central ou o banco.
