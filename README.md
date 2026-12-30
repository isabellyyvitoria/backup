<div align="center">

# Verificador de Backup

**Você fez a cópia. Mas ela ficou igual ao original?**

![Verificador de Backup](assets/previa.svg)

</div>

## Demonstração

▶ [Acessar o Verificador de Backup](https://isabellyyvitoria.github.io/backup/)

Copiar os arquivos para um pendrive, um HD externo ou outra pasta é só metade do backup. A outra metade é conferir se a cópia chegou inteira. Tamanho parecido e nome igual não garantem nada: um arquivo pode ter sido editado, copiado pela metade ou corrompido no caminho, e a gente só descobre quando precisa dele.

O **Verificador de Backup** confere isso de verdade. Ele calcula o hash SHA-256 de cada arquivo original e de cada arquivo da cópia, casa os pares pelo nome e mostra, um por um, o que está igual, o que está diferente, o que faltou e o que sobrou. Tudo é calculado no próprio navegador: nenhum arquivo sai do aparelho.

## Para quem serve

Para quem guarda documento, foto ou trabalho em cópia de segurança e quer ter certeza de que a cópia presta. Também serve para conferir um arquivo baixado contra o hash que o site informou.

## Como funciona

1. Selecione os arquivos originais de um lado e os arquivos da cópia do outro. Pode ser vários de uma vez, uma pasta inteira ou arrastar e soltar.
2. Clique em **Conferir cópias** e acompanhe a leitura arquivo por arquivo.
3. Veja o resumo e a tabela com o resultado de cada arquivo. Dá para filtrar só os problemas.
4. Baixe o relatório em Markdown ou a planilha em CSV, se quiser guardar o registro da conferência.

## Manifesto: conferir depois, sem o original do lado

Além da comparação direta, a ferramenta gera um **manifesto**: uma lista com o nome e o hash de cada arquivo, em `.txt` no mesmo formato do comando `sha256sum` do Linux, ou em `.json` com o tamanho junto. Você guarda o manifesto junto do backup e, meses depois, seleciona os arquivos e o manifesto para saber se continuam intactos — mesmo sem ter mais o original para comparar.

Também há uma conferência avulsa: selecione um arquivo só, veja o hash dele e cole o hash esperado para comparar na hora.

## O que a ferramenta mostra — e o que ela não inventa

- **Igual** significa conteúdo idêntico, byte a byte, mesmo que a data do arquivo seja outra.
- **Diferente** significa que a cópia existe, mas o conteúdo mudou. A ferramenta separa "mesmo tamanho, conteúdo diferente" de "tamanho e conteúdo diferentes", mas não afirma o motivo: pode ser edição, cópia incompleta ou corrupção, e quem conhece os arquivos é você.
- **Falta na cópia** e **sobra na cópia** aparecem separados, porque são problemas diferentes.
- Arquivo que não pôde ser lido aparece como erro de leitura, nunca como igual.

## Limitações honestas

- O casamento entre original e cópia é pelo nome (com caminho, quando a pasta é selecionada). Se você renomeou os arquivos na cópia, eles aparecem como faltando e sobrando.
- Cada arquivo é lido inteiro na memória do navegador para calcular o hash. Em aparelho com pouca memória, arquivos muito grandes devem ser conferidos um por vez.
- O cálculo de hash usa a Web Crypto API, que os navegadores liberam em página https ou localhost.
- A ferramenta confere conteúdo, não faz a cópia nem restaura arquivo danificado. Ela aponta o problema; a correção é recopiar a partir de uma fonte boa.

## Tecnologias

HTML, CSS e JavaScript puros, sem framework e sem servidor. O hash é calculado com a Web Crypto API (`crypto.subtle.digest`) e os arquivos são lidos com a File API. Nenhum dado é enviado ou salvo: fechar a página apaga tudo.

## Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` | Estrutura e conteúdo da interface |
| `style.css` | Visual simples de ferramenta de trabalho, temas e adaptação ao celular |
| `script.js` | Núcleo de comparação/manifesto e comportamento da interface |
| `tests/backup.test.mjs` | Testes automatizados do núcleo |
| `assets/previa.svg` | Faixa de apresentação do projeto |
| `README.md` | Documentação do projeto |

## Testes

Os testes automatizados foram executados com sucesso: **39 verificações aprovadas**, cobrindo vetores SHA-256 conhecidos, validação de hash, casamento por nome com caixa e caminho diferentes, detecção de conteúdo trocado com o mesmo tamanho, arquivo faltando e sobrando, nomes repetidos, manifesto em texto e JSON com ida e volta, conferência contra manifesto, relatórios em CSV e Markdown e comparação de hash avulso.

```bash
node tests/backup.test.mjs
```

## Minha participação

O projeto faz parte de uma coleção independente de aplicações úteis ligadas a Redes de Computadores e infraestrutura. A ideia veio de uma pergunta simples de suporte: backup que nunca foi conferido é só uma esperança. A decisão central foi a ferramenta ser honesta sobre o que sabe — ela prova igualdade de conteúdo pelo hash, aponta diferença sem inventar causa e deixa claro onde estão os limites dela.

## Desenvolvedora

**Isabelly Santos**

Técnica em Redes de Computadores e fundadora do TIABC Vagas, com interesse em infraestrutura, Segurança da Informação, Cloud Computing e Ciência de Dados.

[LinkedIn](https://www.linkedin.com/in/isabellysvantos) · [GitHub](https://github.com/isabellyyvitoria)

---

Projeto independente desenvolvido por Isabelly Santos.
