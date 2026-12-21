# TAZZ IA · Test Lab V4.3

Central pessoal para registrar experimentos com IA e comparar execuções. HTML, CSS e JavaScript, sem instalação de dependências.

## Como começar

Abra **index.html** ou, na pasta do projeto, execute `python -m http.server 8080 --bind 127.0.0.1` e acesse http://127.0.0.1:8080/. Para usar captura de tela e área de transferência, prefira localhost ou HTTPS. A permissão depende do navegador.

Em **Meus dados**, crie um teste e registre duas execuções. Em **Comparar**, selecione o experimento, depois A e B. Cada nota preenchida entre 0 e 100 entra na média com o mesmo peso. O indicador B − A representa pontos, sem inferência estatística. A média geral mistura tarefas diferentes. Para avaliar o mesmo objetivo, use o recorte por teste.

## Quatro versões

| Entrada | Fluxo inicial |
| --- | --- |
| [Integrada](index.html) | Painel geral, testes recentes, médias e comparação |
| [Dev sênior](dev.html) | Tabela por execução, arquivos, modelos e exportação CSV |
| [UI/UX](ux.html) | Quadro por etapa com atalhos de edição e registro |
| [Web design](web.html) | Galeria de imagens e capas por categoria |

O seletor de versões permite alternar no mesmo arquivo. Os quatro pontos de entrada compartilham a lógica. Em **Testes**, use busca, filtros e ordenação para escolher entre lista, quadro, galeria e tabela.

## Dados e migração

- A V3 somava exemplos ao desempenho real. Agora os conjuntos são separados e todo teste novo vai para **Meus dados**. Duplique uma estrutura de exemplo para começar sem copiar notas.
- Os dados ficam no navegador (IndexedDB, com alternativa limitada em localStorage). Não há sincronização, conta, execução automática de IA ou envio dos registros ao GitHub. Use apenas uma aba para editar por vez.
- Antes de trocar de endereço, arquivo ou navegador, exporte o JSON na versão antiga. Em **Backup** na nova versão, importe o JSON. Mesclar adiciona os testes e pode duplicá-los. Substituir requer confirmação. O JSON contém todos os anexos e pode incluir conteúdo privado.
- Imagens e arquivos de código aceitam até 15 MB por arquivo (15.728.640 bytes). O mesmo limite vale para colagem, captura de tela e restauração de anexos pelo backup. O espaço disponível depende do armazenamento do navegador. A opção Ver código exibe o arquivo como texto. O CSV contém resultados sem anexos e não substitui o backup.
- A exclusão pode ser desfeita na mesma sessão até a próxima alteração. A gravação ainda usa o conjunto completo de dados. Para muitas imagens, recomenda-se guardar anexos separadamente em uma próxima versão.

## Manutenção

- `core.js` reúne regras de cálculo, pareamento, validação e exportação.
- `app.js` reúne interface, evidências, persistência e navegação.
- `style.css` define identidade visual, responsividade e foco.
- Rode `node --test test.cjs` com Node 20 ou posterior. Os testes de renderização usam um ambiente simulado. Verifique também teclado, responsividade, captura e restauração em um navegador real.

## Interações da V4.1

O menu e o seletor de dados mantêm os botões durante a navegação. O realce se desloca até a opção ativa e a troca de painel acompanha a direção da aba. A preferência de redução de movimento do sistema desativa as animações. O arquivo [TAZZ-Test-Lab-V4.3-Integrada.html](TAZZ-Test-Lab-V4.3-Integrada.html) inclui estilos e scripts para uso local em um só arquivo.

## Prévia de HTML

Anexe um .html ou .htm e clique em **Abrir no navegador** no formulário ou na lista salva. A prévia usa uma nova aba. Se o navegador bloquear a aba, a prévia aparece dentro do Test Lab.

Anexe os arquivos CSS e JavaScript referenciados pelo HTML no mesmo teste ou na mesma execução. O sistema usa o nome final de cada arquivo, sem distinguir pastas. Use nomes únicos. A prévia roda em um iframe isolado, com scripts permitidos e sem acesso direto à origem do Test Lab. Não é uma hospedagem completa. Recursos remotos, chamadas de API, importações relativas de módulos e recursos locais fora do conjunto podem não funcionar. Evite executar código de origem desconhecida.
