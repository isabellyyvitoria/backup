"use strict";

/* Verificador de Backup
   Compara arquivos originais com as cópias pelo hash SHA-256,
   gera manifesto e confere arquivos contra um manifesto guardado.
   Tudo roda no navegador: nenhum arquivo sai do aparelho. */

// ---------- núcleo (funções puras, testáveis) ----------

function normalizarHash(texto) {
  if (typeof texto !== "string") return null;
  const limpo = texto.trim().toLowerCase().replace(/\s+/g, "");
  return /^[0-9a-f]{64}$/.test(limpo) ? limpo : null;
}

function formatarTamanho(bytes) {
  if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return bytes + " B";
  const unidades = ["KB", "MB", "GB", "TB"];
  let valor = bytes / 1024;
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024;
    i++;
  }
  const texto = valor >= 100 ? valor.toFixed(0) : valor.toFixed(1).replace(".", ",");
  return texto + " " + unidades[i];
}

// Nome usado para casar original e cópia: caminho com barras normais,
// sem "./" no começo e sem diferenciar maiúsculas.
function chaveNome(nome) {
  return String(nome || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .trim()
    .toLowerCase();
}

function nomeExibicao(entrada) {
  return String(entrada.nome || "").replace(/\\/g, "/").replace(/^\.\//, "");
}

// Agrupa entradas pela chave do nome, mantendo a ordem de chegada.
// Nomes repetidos viram fila: o primeiro original casa com a primeira cópia.
function agrupar(entradas) {
  const mapa = new Map();
  for (const entrada of entradas) {
    const chave = chaveNome(entrada.nome);
    if (!mapa.has(chave)) mapa.set(chave, []);
    mapa.get(chave).push(entrada);
  }
  return mapa;
}

function compararPar(original, copia) {
  if (original.erro || copia.erro) {
    return { status: "erro", motivo: original.erro || copia.erro };
  }
  const hashOriginal = normalizarHash(original.hash || "");
  const hashCopia = normalizarHash(copia.hash || "");
  if (!hashOriginal || !hashCopia) {
    return { status: "erro", motivo: "hash não calculado" };
  }
  if (hashOriginal === hashCopia) return { status: "igual", motivo: "" };
  const motivo = original.tamanho === copia.tamanho
    ? "mesmo tamanho, conteúdo diferente"
    : "tamanho e conteúdo diferentes";
  return { status: "diferente", motivo };
}

// originais e copias: listas de { nome, tamanho, hash, erro? }
function compararListas(originais, copias) {
  const copiasPorNome = agrupar(copias);
  const linhas = [];

  for (const original of originais) {
    const fila = copiasPorNome.get(chaveNome(original.nome));
    if (fila && fila.length > 0) {
      const copia = fila.shift();
      const { status, motivo } = compararPar(original, copia);
      linhas.push({ nome: nomeExibicao(original), status, motivo, original, copia });
    } else {
      linhas.push({
        nome: nomeExibicao(original),
        status: original.erro ? "erro" : "falta-na-copia",
        motivo: original.erro || "não encontrei esse arquivo na cópia",
        original,
        copia: null,
      });
    }
  }

  for (const fila of copiasPorNome.values()) {
    for (const copia of fila) {
      linhas.push({
        nome: nomeExibicao(copia),
        status: copia.erro ? "erro" : "sobra-na-copia",
        motivo: copia.erro || "está na cópia, mas não estava nos originais",
        original: null,
        copia,
      });
    }
  }

  return linhas;
}

function resumir(linhas) {
  const resumo = {
    totalOriginais: 0,
    iguais: 0,
    diferentes: 0,
    faltando: 0,
    sobrando: 0,
    erros: 0,
    tamanhoOriginal: 0,
    tamanhoIgual: 0,
  };
  for (const linha of linhas) {
    if (linha.original) {
      resumo.totalOriginais++;
      resumo.tamanhoOriginal += linha.original.tamanho || 0;
    }
    if (linha.status === "igual") {
      resumo.iguais++;
      resumo.tamanhoIgual += linha.original ? linha.original.tamanho || 0 : 0;
    } else if (linha.status === "diferente") resumo.diferentes++;
    else if (linha.status === "falta-na-copia" || linha.status === "falta") resumo.faltando++;
    else if (linha.status === "sobra-na-copia" || linha.status === "sobra") resumo.sobrando++;
    else if (linha.status === "erro") resumo.erros++;
  }
  resumo.percentualIgual = resumo.totalOriginais > 0
    ? Math.round((resumo.iguais / resumo.totalOriginais) * 100)
    : 0;
  resumo.problemas = resumo.diferentes + resumo.faltando + resumo.sobrando + resumo.erros;
  return resumo;
}

// ---------- manifesto ----------

function entradasValidas(entradas) {
  return entradas
    .filter((e) => normalizarHash(e.hash || ""))
    .map((e) => ({
      nome: nomeExibicao(e),
      tamanho: e.tamanho || 0,
      hash: normalizarHash(e.hash),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// Mesmo formato do sha256sum do Linux: hash, dois espaços, nome.
function gerarManifestoTexto(entradas) {
  return entradasValidas(entradas)
    .map((e) => e.hash + "  " + e.nome)
    .join("\n") + "\n";
}

function gerarManifestoJSON(entradas, dataISO) {
  return JSON.stringify({
    ferramenta: "Verificador de Backup",
    algoritmo: "SHA-256",
    geradoEm: dataISO || new Date().toISOString(),
    arquivos: entradasValidas(entradas),
  }, null, 2) + "\n";
}

// Aceita manifesto .txt (formato sha256sum) ou .json (desta ferramenta
// ou lista simples de { nome, hash }). Linhas inválidas são contadas,
// não viram arquivo inventado.
function lerManifesto(texto) {
  const conteudo = String(texto || "").trim();
  if (!conteudo) return { entradas: [], invalidas: 0 };

  if (conteudo.startsWith("{") || conteudo.startsWith("[")) {
    try {
      const dados = JSON.parse(conteudo);
      const lista = Array.isArray(dados) ? dados : dados.arquivos;
      if (!Array.isArray(lista)) return { entradas: [], invalidas: 1 };
      const entradas = [];
      let invalidas = 0;
      for (const item of lista) {
        const hash = item && normalizarHash(item.hash || item.sha256 || "");
        const nome = item && (item.nome || item.name || item.arquivo);
        if (hash && nome) {
          entradas.push({ nome: String(nome), tamanho: item.tamanho || item.size || 0, hash });
        } else {
          invalidas++;
        }
      }
      return { entradas, invalidas };
    } catch (e) {
      return { entradas: [], invalidas: 1 };
    }
  }

  const entradas = [];
  let invalidas = 0;
  for (const linhaBruta of conteudo.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha || linha.startsWith("#")) continue;
    // hash + espaços + nome (o "*" é o marcador de modo binário do sha256sum)
    const achado = linha.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (achado) {
      entradas.push({ nome: achado[2].trim(), tamanho: 0, hash: achado[1].toLowerCase() });
    } else {
      invalidas++;
    }
  }
  return { entradas, invalidas };
}

function conferirManifesto(manifesto, arquivos) {
  const linhas = compararListas(manifesto, arquivos);
  // No manifesto, os nomes dos status ficam mais curtos para a tela.
  for (const linha of linhas) {
    if (linha.status === "falta-na-copia") {
      linha.status = "falta";
      linha.motivo = "está no manifesto, mas o arquivo não foi selecionado";
    } else if (linha.status === "sobra-na-copia") {
      linha.status = "sobra";
      linha.motivo = "arquivo selecionado que não está no manifesto";
    }
  }
  return linhas;
}

// ---------- relatórios ----------

const ROTULOS = {
  "igual": "Igual",
  "diferente": "Diferente",
  "falta-na-copia": "Falta na cópia",
  "sobra-na-copia": "Sobra na cópia",
  "falta": "Não encontrado",
  "sobra": "Fora do manifesto",
  "erro": "Erro ao ler",
};

function escaparCSV(valor) {
  const texto = String(valor == null ? "" : valor);
  return /[";\n]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
}

function relatorioCSV(linhas) {
  const cabecalho = "arquivo;resultado;motivo;tamanho_original_bytes;tamanho_copia_bytes;hash_original;hash_copia";
  const corpo = linhas.map((linha) => [
    linha.nome,
    ROTULOS[linha.status] || linha.status,
    linha.motivo || "",
    linha.original ? linha.original.tamanho || 0 : "",
    linha.copia ? linha.copia.tamanho || 0 : "",
    linha.original ? linha.original.hash || "" : "",
    linha.copia ? linha.copia.hash || "" : "",
  ].map(escaparCSV).join(";"));
  return "﻿" + [cabecalho].concat(corpo).join("\r\n") + "\r\n";
}

function relatorioMarkdown(linhas, resumo, dataTexto) {
  const partes = [];
  partes.push("# Relatório de conferência de backup");
  partes.push("");
  partes.push("Data: " + (dataTexto || new Date().toLocaleString("pt-BR")));
  partes.push("");
  partes.push("- Arquivos originais: " + resumo.totalOriginais);
  partes.push("- Iguais: " + resumo.iguais + " (" + resumo.percentualIgual + "%)");
  partes.push("- Diferentes: " + resumo.diferentes);
  partes.push("- Faltando na cópia: " + resumo.faltando);
  partes.push("- Sobrando na cópia: " + resumo.sobrando);
  partes.push("- Erros de leitura: " + resumo.erros);
  partes.push("");
  partes.push("| Arquivo | Resultado | Observação |");
  partes.push("|---|---|---|");
  for (const linha of linhas) {
    const nome = linha.nome.replace(/\|/g, "\\|");
    const motivo = (linha.motivo || "").replace(/\|/g, "\\|");
    partes.push("| " + nome + " | " + (ROTULOS[linha.status] || linha.status) + " | " + motivo + " |");
  }
  partes.push("");
  partes.push("Conferência feita com hash SHA-256 pelo Verificador de Backup, de Isabelly Santos.");
  return partes.join("\n") + "\n";
}

function hashConfere(hashCalculado, hashEsperado) {
  const calculado = normalizarHash(hashCalculado || "");
  const esperado = normalizarHash(hashEsperado || "");
  if (!calculado || !esperado) return null;
  return calculado === esperado;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizarHash, formatarTamanho, chaveNome, compararListas, resumir,
    gerarManifestoTexto, gerarManifestoJSON, lerManifesto, conferirManifesto,
    relatorioCSV, relatorioMarkdown, hashConfere, ROTULOS,
  };
}

// ---------- interface (só no navegador) ----------

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);

  const estado = {
    originais: [],   // File[]
    copias: [],      // File[]
    paraManifesto: [], // File[]
    linhas: [],
    resumo: null,
    hashAvulso: "",
  };

  function nomeDoArquivo(arquivo) {
    return arquivo.webkitRelativePath || arquivo.name;
  }

  function descreverSelecao(arquivos) {
    if (!arquivos.length) return "Nenhum arquivo selecionado.";
    const total = arquivos.reduce((soma, a) => soma + a.size, 0);
    const rotulo = arquivos.length === 1 ? "1 arquivo" : arquivos.length + " arquivos";
    return rotulo + " · " + formatarTamanho(total) + " no total.";
  }

  function atualizarSelecoes() {
    $("estado-original").textContent = descreverSelecao(estado.originais);
    $("estado-copia").textContent = descreverSelecao(estado.copias);
    $("botao-conferir").disabled = !(estado.originais.length && estado.copias.length);
  }

  function definirArquivos(lado, lista) {
    const arquivos = Array.from(lista || []);
    if (lado === "original") estado.originais = arquivos;
    else estado.copias = arquivos;
    atualizarSelecoes();
  }

  async function calcularHash(arquivo) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error("este navegador não liberou o cálculo de hash nesta página (é preciso abrir por https ou localhost)");
    }
    const conteudo = await arquivo.arrayBuffer();
    const resumo = await crypto.subtle.digest("SHA-256", conteudo);
    return Array.from(new Uint8Array(resumo))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  // Calcula o hash de cada arquivo, um por vez, avisando o andamento.
  async function prepararEntradas(arquivos, elementoProgresso, rotulo) {
    const entradas = [];
    for (let i = 0; i < arquivos.length; i++) {
      const arquivo = arquivos[i];
      elementoProgresso.textContent =
        rotulo + " " + (i + 1) + " de " + arquivos.length + ": " + nomeDoArquivo(arquivo);
      try {
        const hash = await calcularHash(arquivo);
        entradas.push({ nome: nomeDoArquivo(arquivo), tamanho: arquivo.size, hash });
      } catch (e) {
        entradas.push({
          nome: nomeDoArquivo(arquivo),
          tamanho: arquivo.size,
          hash: "",
          erro: "não consegui ler este arquivo",
        });
      }
    }
    return entradas;
  }

  function baixar(nomeArquivo, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const link = document.createElement("a");
    link.href = url;
    link.download = nomeArquivo;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function celula(texto, classe) {
    const td = document.createElement("td");
    td.textContent = texto;
    if (classe) td.className = classe;
    return td;
  }

  function hashCurto(hash) {
    return hash ? hash.slice(0, 12) + "…" : "—";
  }

  function desenharResultado() {
    const filtro = $("filtro").value;
    const corpo = $("corpo-tabela");
    corpo.textContent = "";
    let visiveis = 0;

    for (const linha of estado.linhas) {
      if (filtro === "problemas" && linha.status === "igual") continue;
      if (filtro === "iguais" && linha.status !== "igual") continue;
      visiveis++;
      const tr = document.createElement("tr");
      tr.appendChild(celula(linha.nome, "nome"));
      tr.appendChild(celula(linha.original ? formatarTamanho(linha.original.tamanho) : "—"));
      tr.appendChild(celula(linha.copia ? formatarTamanho(linha.copia.tamanho) : "—"));
      const resultado = celula(
        (ROTULOS[linha.status] || linha.status) + (linha.motivo ? " — " + linha.motivo : ""),
        "resultado-" + linha.status
      );
      tr.appendChild(resultado);
      const hash = (linha.original && linha.original.hash) || (linha.copia && linha.copia.hash) || "";
      const tdHash = celula(hashCurto(hash), "hash-celula");
      if (hash) tdHash.title = hash;
      tr.appendChild(tdHash);
      corpo.appendChild(tr);
    }
    $("tabela-vazia").hidden = visiveis > 0;
  }

  function textoResumo(resumo) {
    if (resumo.problemas === 0) {
      return "Tudo igual: os " + resumo.totalOriginais +
        " arquivos da cópia conferem com os originais (" +
        formatarTamanho(resumo.tamanhoOriginal) + ").";
    }
    const partes = [resumo.iguais + " de " + resumo.totalOriginais + " iguais (" + resumo.percentualIgual + "%)"];
    if (resumo.diferentes) partes.push(resumo.diferentes + " diferente(s)");
    if (resumo.faltando) partes.push(resumo.faltando + " faltando na cópia");
    if (resumo.sobrando) partes.push(resumo.sobrando + " sobrando na cópia");
    if (resumo.erros) partes.push(resumo.erros + " com erro de leitura");
    return partes.join(" · ") + ".";
  }

  async function conferirCopias() {
    const progresso = $("progresso");
    progresso.className = "progresso";
    $("botao-conferir").disabled = true;
    try {
      const originais = await prepararEntradas(estado.originais, progresso, "Lendo original");
      const copias = await prepararEntradas(estado.copias, progresso, "Lendo cópia");
      estado.linhas = compararListas(originais, copias);
      estado.resumo = resumir(estado.linhas);
      $("resumo").textContent = textoResumo(estado.resumo);
      $("resultado").hidden = false;
      desenharResultado();
      progresso.textContent = "Conferência terminada.";
      progresso.className = "progresso " + (estado.resumo.problemas === 0 ? "ok" : "erro");
    } finally {
      atualizarSelecoes();
    }
  }

  async function gerarManifesto(formato) {
    const progresso = $("progresso-manifesto");
    progresso.className = "progresso";
    if (!estado.originais.length) {
      progresso.textContent = "Selecione os arquivos originais na etapa 1 primeiro.";
      progresso.className = "progresso erro";
      return;
    }
    const entradas = await prepararEntradas(estado.originais, progresso, "Lendo");
    const hoje = new Date().toISOString().slice(0, 10);
    if (formato === "json") {
      baixar("manifesto-backup-" + hoje + ".json", gerarManifestoJSON(entradas), "application/json");
    } else {
      baixar("manifesto-backup-" + hoje + ".txt", gerarManifestoTexto(entradas), "text/plain");
    }
    progresso.textContent = "Manifesto gerado com " + entradasValidas(entradas).length + " arquivo(s). Guarde junto do backup.";
    progresso.className = "progresso ok";
  }

  async function conferirComManifesto() {
    const progresso = $("progresso-conferir-manifesto");
    progresso.className = "progresso";
    const { entradas, invalidas } = lerManifesto($("texto-manifesto").value);
    if (!entradas.length) {
      progresso.textContent = "Não encontrei nenhum hash válido no manifesto. Confira o conteúdo colado ou selecione o arquivo do manifesto.";
      progresso.className = "progresso erro";
      return;
    }
    if (!estado.paraManifesto.length) {
      progresso.textContent = "Selecione os arquivos que você quer conferir.";
      progresso.className = "progresso erro";
      return;
    }
    const arquivos = await prepararEntradas(estado.paraManifesto, progresso, "Lendo");
    const linhas = conferirManifesto(entradas, arquivos);
    const resumo = resumir(linhas);
    let texto = textoResumo(resumo).replace("da cópia conferem com os originais", "conferem com o manifesto");
    if (invalidas) texto += " (" + invalidas + " linha(s) do manifesto não foram entendidas e ficaram de fora.)";
    $("resumo-manifesto").textContent = texto;

    const corpo = $("corpo-tabela-manifesto");
    corpo.textContent = "";
    for (const linha of linhas) {
      const tr = document.createElement("tr");
      tr.appendChild(celula(linha.nome, "nome"));
      const tamanho = linha.copia ? linha.copia.tamanho : linha.original ? linha.original.tamanho : 0;
      tr.appendChild(celula(tamanho ? formatarTamanho(tamanho) : "—"));
      tr.appendChild(celula(
        (ROTULOS[linha.status] || linha.status) + (linha.motivo ? " — " + linha.motivo : ""),
        "resultado-" + linha.status
      ));
      const hash = (linha.original && linha.original.hash) || "";
      const tdHash = celula(hashCurto(hash), "hash-celula");
      if (hash) tdHash.title = hash;
      tr.appendChild(tdHash);
      corpo.appendChild(tr);
    }
    $("resultado-manifesto").hidden = false;
    progresso.textContent = "Conferência com o manifesto terminada.";
    progresso.className = "progresso " + (resumo.problemas === 0 ? "ok" : "erro");
  }

  function compararAvulso() {
    const resultado = $("resultado-avulso");
    const esperado = $("hash-esperado").value;
    if (!estado.hashAvulso || !esperado.trim()) {
      resultado.textContent = "";
      resultado.className = "progresso";
      return;
    }
    const confere = hashConfere(estado.hashAvulso, esperado);
    if (confere === null) {
      resultado.textContent = "O hash colado não parece um SHA-256 válido: são 64 caracteres, só números e letras de a a f.";
      resultado.className = "progresso erro";
    } else if (confere) {
      resultado.textContent = "Confere: o arquivo é exatamente o esperado.";
      resultado.className = "progresso ok";
    } else {
      resultado.textContent = "Não confere: o conteúdo deste arquivo é diferente do hash esperado.";
      resultado.className = "progresso erro";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Tema: segue o aparelho e o botão alterna na hora.
    const botaoTema = $("botao-tema");
    function aplicarTema(escuro) {
      document.documentElement.dataset.tema = escuro ? "escuro" : "claro";
      botaoTema.textContent = escuro ? "Tema claro" : "Tema escuro";
    }
    aplicarTema(window.matchMedia("(prefers-color-scheme: dark)").matches);
    botaoTema.addEventListener("click", () => {
      aplicarTema(document.documentElement.dataset.tema !== "escuro");
    });

    $("input-original").addEventListener("change", (e) => definirArquivos("original", e.target.files));
    $("input-original-pasta").addEventListener("change", (e) => definirArquivos("original", e.target.files));
    $("input-copia").addEventListener("change", (e) => definirArquivos("copia", e.target.files));
    $("input-copia-pasta").addEventListener("change", (e) => definirArquivos("copia", e.target.files));

    for (const [caixaId, lado] of [["caixa-original", "original"], ["caixa-copia", "copia"]]) {
      const caixa = $(caixaId);
      caixa.addEventListener("dragover", (e) => {
        e.preventDefault();
        caixa.classList.add("arrastando");
      });
      caixa.addEventListener("dragleave", () => caixa.classList.remove("arrastando"));
      caixa.addEventListener("drop", (e) => {
        e.preventDefault();
        caixa.classList.remove("arrastando");
        definirArquivos(lado, e.dataTransfer.files);
      });
    }

    $("botao-conferir").addEventListener("click", conferirCopias);
    $("botao-limpar").addEventListener("click", () => {
      estado.originais = [];
      estado.copias = [];
      estado.linhas = [];
      estado.resumo = null;
      $("resultado").hidden = true;
      $("progresso").textContent = "";
      atualizarSelecoes();
    });
    $("filtro").addEventListener("change", desenharResultado);
    $("botao-relatorio-md").addEventListener("click", () => {
      if (estado.resumo) baixar("relatorio-backup.md", relatorioMarkdown(estado.linhas, estado.resumo), "text/markdown");
    });
    $("botao-relatorio-csv").addEventListener("click", () => {
      baixar("relatorio-backup.csv", relatorioCSV(estado.linhas), "text/csv");
    });

    $("botao-manifesto-txt").addEventListener("click", () => gerarManifesto("txt"));
    $("botao-manifesto-json").addEventListener("click", () => gerarManifesto("json"));

    $("input-manifesto").addEventListener("change", async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      $("texto-manifesto").value = await arquivo.text();
      const { entradas, invalidas } = lerManifesto($("texto-manifesto").value);
      $("estado-manifesto").textContent = entradas.length
        ? "Manifesto carregado: " + entradas.length + " arquivo(s)" + (invalidas ? ", " + invalidas + " linha(s) ignorada(s)." : ".")
        : "Não encontrei hash válido nesse arquivo.";
    });

    $("input-conferir-manifesto").addEventListener("change", (e) => {
      estado.paraManifesto = Array.from(e.target.files || []);
      $("estado-conferir-manifesto").textContent = descreverSelecao(estado.paraManifesto);
    });
    $("botao-conferir-manifesto").addEventListener("click", conferirComManifesto);

    $("input-avulso").addEventListener("change", async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      $("estado-avulso").textContent = arquivo.name + " · " + formatarTamanho(arquivo.size) + " — calculando…";
      try {
        estado.hashAvulso = await calcularHash(arquivo);
        $("estado-avulso").textContent = arquivo.name + " · " + formatarTamanho(arquivo.size);
        const caixaHash = $("hash-avulso");
        caixaHash.textContent = estado.hashAvulso;
        caixaHash.hidden = false;
        $("botao-copiar-hash").hidden = false;
        compararAvulso();
      } catch (erro) {
        estado.hashAvulso = "";
        $("estado-avulso").textContent = "Não consegui ler este arquivo.";
      }
    });
    $("botao-copiar-hash").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(estado.hashAvulso);
        $("botao-copiar-hash").textContent = "Hash copiado";
        setTimeout(() => { $("botao-copiar-hash").textContent = "Copiar hash"; }, 2000);
      } catch (e) {
        $("resultado-avulso").textContent = "Não consegui copiar automaticamente; selecione o hash e copie na mão.";
      }
    });
    $("hash-esperado").addEventListener("input", compararAvulso);

    atualizarSelecoes();
  });
}
