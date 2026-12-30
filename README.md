# Verificador de Backup

![Verificador de Backup](assets/previa.svg)

**Verificação de integridade de arquivos por SHA-256**

## Demonstração

▶ [Acessar o Verificador de Backup](https://isabellyyvitoria.github.io/backup/)

## Contexto

A realização de cópias de segurança não garante, por si só, que os arquivos foram copiados corretamente. Diferenças de conteúdo, arquivos ausentes e alterações podem comprometer a confiabilidade de um backup.

## Objetivo

Desenvolver uma aplicação capaz de comparar arquivos originais e suas cópias, identificando divergências por meio de hashes SHA-256.

## Solução desenvolvida

O Verificador de Backup calcula o hash de cada arquivo, compara os resultados e apresenta individualmente a situação dos arquivos analisados.

## Funcionalidades

- Seleção de arquivos originais e cópias.
- Comparação por SHA-256.
- Identificação de arquivos idênticos.
- Identificação de arquivos com conteúdo diferente.
- Detecção de arquivos ausentes ou excedentes.
- Geração de manifestos em TXT e JSON.
- Verificação posterior utilizando manifestos.
- Comparação individual de hashes.
- Relatórios em Markdown e CSV.
- Filtros para visualizar divergências.

## Decisões técnicas

O cálculo utiliza a Web Crypto API, por meio de `crypto.subtle.digest`, enquanto a leitura dos arquivos é realizada pela File API. O processamento ocorre no próprio navegador, sem envio dos arquivos para um servidor.

## Tecnologias

- HTML
- CSS
- JavaScript
- Web Crypto API
- File API
- Node.js para testes automatizados

## Testes

39 verificações automatizadas aprovadas, incluindo vetores SHA-256, comparação de arquivos, manifestos e geração de relatórios.

```bash
node tests/backup.test.mjs
```

## Limitações

A ferramenta verifica a integridade dos arquivos, mas não realiza cópias, restaura arquivos danificados ou identifica a causa de uma divergência. Arquivos muito grandes podem exigir mais memória do navegador.

## Resultado

Uma aplicação voltada à verificação de integridade de dados, demonstrando a utilização de funções de hash e recursos do navegador em processos relacionados à segurança e à confiabilidade de backups.

## Repositório

[https://github.com/isabellyyvitoria/backup](https://github.com/isabellyyvitoria/backup)

## Estrutura

```text
backup/
├── index.html
├── style.css
├── script.js
├── assets/
│   └── previa.svg
└── tests/
    └── backup.test.mjs
```

## Desenvolvedora

Isabelly Santos — técnica em Redes de Computadores e fundadora do TIABC Vagas.

[LinkedIn](https://www.linkedin.com/in/isabellysvantos) · [GitHub](https://github.com/isabellyyvitoria)
