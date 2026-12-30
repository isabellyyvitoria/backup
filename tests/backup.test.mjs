import assert from "node:assert";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const require = createRequire(import.meta.url);
const {
  normalizarHash, formatarTamanho, chaveNome, compararListas, resumir,
  gerarManifestoTexto, gerarManifestoJSON, lerManifesto, conferirManifesto,
  relatorioCSV, relatorioMarkdown, hashConfere,
} = require("../script.js");

let total = 0;
function ok(cond, nome) { assert.ok(cond, nome); total++; console.log("✓", nome); }

const sha = (texto) => createHash("sha256").update(texto).digest("hex");
const HASH_VAZIO = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const HASH_ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

ok(sha("") === HASH_VAZIO && sha("abc") === HASH_ABC, "vetores SHA-256 conhecidos conferem");
ok(normalizarHash("  " + HASH_ABC.toUpperCase() + " ") === HASH_ABC, "hash aceita maiúsculas e espaços nas pontas");
ok(normalizarHash(HASH_ABC.slice(0, 63)) === null, "hash curto é recusado");
ok(normalizarHash("z".repeat(64)) === null, "hash com letra fora de a-f é recusado");
ok(normalizarHash(null) === null, "hash ausente vira nulo, sem quebrar");

ok(formatarTamanho(0) === "0 B" && formatarTamanho(512) === "512 B", "tamanho em bytes");
ok(formatarTamanho(1536) === "1,5 KB", "tamanho em KB com vírgula");
ok(formatarTamanho(5 * 1024 * 1024) === "5,0 MB", "tamanho em MB");
ok(formatarTamanho(-1) === "—", "tamanho inválido não inventa número");

ok(chaveNome("Pasta\\Documento.PDF") === "pasta/documento.pdf", "chave do nome normaliza barra e caixa");
ok(chaveNome("./foto.jpg") === "foto.jpg", "chave do nome tira o ./ do começo");

const originais = [
  { nome: "documento.pdf", tamanho: 100, hash: sha("conteudo a") },
  { nome: "foto.jpg", tamanho: 200, hash: sha("foto original") },
  { nome: "planilha.xlsx", tamanho: 300, hash: sha("planilha") },
  { nome: "notas.txt", tamanho: 50, hash: sha("notas") },
];
const copias = [
  { nome: "DOCUMENTO.PDF", tamanho: 100, hash: sha("conteudo a") },
  { nome: "foto.jpg", tamanho: 200, hash: sha("foto alterada") },
  { nome: "planilha.xlsx", tamanho: 310, hash: sha("planilha maior") },
  { nome: "extra.zip", tamanho: 999, hash: sha("extra") },
];
const linhas = compararListas(originais, copias);
const porNome = Object.fromEntries(linhas.map((l) => [l.nome.toLowerCase(), l]));

ok(porNome["documento.pdf"].status === "igual", "arquivo idêntico casa mesmo com caixa diferente no nome");
ok(porNome["foto.jpg"].status === "diferente" && porNome["foto.jpg"].motivo.includes("mesmo tamanho"),
  "mesmo tamanho com conteúdo trocado é detectado pelo hash");
ok(porNome["planilha.xlsx"].status === "diferente" && porNome["planilha.xlsx"].motivo.includes("tamanho e conteúdo"),
  "tamanho diferente também é apontado");
ok(porNome["notas.txt"].status === "falta-na-copia", "arquivo que não foi para a cópia é apontado");
ok(porNome["extra.zip"].status === "sobra-na-copia", "arquivo a mais na cópia é apontado");

const resumo = resumir(linhas);
ok(resumo.totalOriginais === 4 && resumo.iguais === 1 && resumo.diferentes === 2 &&
   resumo.faltando === 1 && resumo.sobrando === 1 && resumo.problemas === 4,
  "resumo conta cada situação");
ok(resumo.percentualIgual === 25, "percentual de iguais calculado sobre os originais");

const tudoIgual = compararListas(originais, originais.map((o) => ({ ...o })));
ok(resumir(tudoIgual).problemas === 0 && resumir(tudoIgual).percentualIgual === 100,
  "cópia perfeita fecha em 100% sem problema");

const comErro = compararListas(
  [{ nome: "a.txt", tamanho: 1, hash: "", erro: "não consegui ler este arquivo" }],
  [{ nome: "a.txt", tamanho: 1, hash: sha("a") }]
);
ok(comErro[0].status === "erro", "erro de leitura não vira igual nem diferente");

const repetidos = compararListas(
  [
    { nome: "foto.jpg", tamanho: 1, hash: sha("um") },
    { nome: "foto.jpg", tamanho: 2, hash: sha("dois") },
  ],
  [
    { nome: "foto.jpg", tamanho: 2, hash: sha("dois") },
    { nome: "foto.jpg", tamanho: 1, hash: sha("um") },
  ]
);
ok(repetidos.length === 2 && repetidos.every((l) => l.status === "diferente"),
  "nomes repetidos casam na ordem, sem cruzar os pares");

// Manifesto em texto, ida e volta
const manifestoTxt = gerarManifestoTexto(originais);
ok(manifestoTxt.includes(sha("conteudo a") + "  documento.pdf"), "manifesto txt usa formato do sha256sum");
const lidoTxt = lerManifesto(manifestoTxt);
ok(lidoTxt.entradas.length === 4 && lidoTxt.invalidas === 0, "manifesto txt é lido de volta inteiro");

const comLixo = lerManifesto("# comentário\n\n" + HASH_ABC + " *abc.txt\nlinha qualquer\n" + "f".repeat(64) + "  outro.txt\n");
ok(comLixo.entradas.length === 2 && comLixo.invalidas === 1,
  "manifesto aceita marcador binário, ignora comentário e conta linha inválida");

const manifestoJson = gerarManifestoJSON(originais, "2026-12-29T00:00:00.000Z");
const lidoJson = lerManifesto(manifestoJson);
ok(lidoJson.entradas.length === 4 && lidoJson.entradas[0].tamanho > 0,
  "manifesto json guarda nome, tamanho e hash");
ok(lerManifesto("{quebrado").entradas.length === 0, "json quebrado não inventa arquivo");
ok(lerManifesto("").entradas.length === 0, "manifesto vazio devolve lista vazia");

const conferido = conferirManifesto(lidoTxt.entradas, [
  { nome: "documento.pdf", tamanho: 100, hash: sha("conteudo a") },
  { nome: "foto.jpg", tamanho: 200, hash: sha("foto trocada depois") },
  { nome: "novo.txt", tamanho: 1, hash: sha("novo") },
]);
const confPorNome = Object.fromEntries(conferido.map((l) => [l.nome, l.status]));
ok(confPorNome["documento.pdf"] === "igual", "manifesto confirma arquivo intacto");
ok(confPorNome["foto.jpg"] === "diferente", "manifesto detecta arquivo alterado depois");
ok(confPorNome["planilha.xlsx"] === "falta", "manifesto aponta arquivo que sumiu");
ok(confPorNome["novo.txt"] === "sobra", "arquivo fora do manifesto é apontado");

// Relatórios
const csv = relatorioCSV(linhas);
ok(csv.startsWith("﻿arquivo;resultado;"), "csv abre em planilha com BOM e ponto e vírgula");
ok(csv.includes("documento.pdf;Igual;"), "csv traz o resultado de cada arquivo");
const csvComPontoEVirgula = relatorioCSV(compararListas(
  [{ nome: "a;b.txt", tamanho: 1, hash: sha("x") }],
  [{ nome: "a;b.txt", tamanho: 1, hash: sha("x") }]
));
ok(csvComPontoEVirgula.includes('"a;b.txt"'), "csv protege nome com ponto e vírgula");

const md = relatorioMarkdown(linhas, resumo, "29/12/2026 19:00");
ok(md.includes("# Relatório de conferência de backup") && md.includes("Iguais: 1 (25%)"),
  "relatório markdown traz o resumo");
ok(md.includes("| foto.jpg | Diferente |"), "relatório markdown lista os problemas");

ok(hashConfere(HASH_ABC, HASH_ABC.toUpperCase()) === true, "hash avulso confere ignorando caixa");
ok(hashConfere(HASH_ABC, HASH_VAZIO) === false, "hash avulso diferente não confere");
ok(hashConfere(HASH_ABC, "não é hash") === null, "hash esperado inválido é sinalizado, não comparado");

console.log("\n" + total + " verificações aprovadas.");
