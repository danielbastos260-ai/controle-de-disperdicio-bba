"use strict";

const $ = (id) => document.getElementById(id);
const dados = DadosDesperdicio;
const form = $("lancamento");
const formFiltros = $("filtros");
const campos = form.elements;
let registros = [];
let editando = null;
let processando = false;
let bancoDisponivel = false;
let resumoAtual = null;

function ultimosSeteDias() {
  const agora = new Date();
  const inicio = new Date(agora);
  inicio.setDate(inicio.getDate() - 6);
  return { inicio: dados.dataLocal(inicio), fim: dados.dataLocal(agora), setor: "", material: "" };
}

let filtro = ultimosSeteDias();

const banco = new Promise((resolver, rejeitar) => {
  const abertura = indexedDB.open("desperdicio-diario-materiais", 1);
  abertura.onupgradeneeded = () => abertura.result.createObjectStore("registros", { keyPath: "id" });
  abertura.onsuccess = () => resolver(abertura.result);
  abertura.onerror = () => rejeitar(abertura.error);
  abertura.onblocked = () => rejeitar(new Error("Banco de dados bloqueado por outra aba."));
});

async function consultarBanco(modo, acao) {
  const conexao = await banco;
  return new Promise((resolver, rejeitar) => {
    const transacao = conexao.transaction("registros", modo);
    transacao.onabort = () => rejeitar(transacao.error ?? new Error("Transação cancelada."));
    const pedido = acao(transacao.objectStore("registros"));
    transacao.oncomplete = () => resolver(pedido.result);
  });
}

function mostrarMensagem(id, texto, erro = false) {
  const elemento = $(id);
  elemento.textContent = texto;
  elemento.classList.toggle("erro", erro);
}

function erroNoFormulario(texto, campo) {
  const anterior = form.querySelector('[aria-invalid="true"]');
  anterior?.removeAttribute("aria-invalid");
  anterior?.removeAttribute("aria-describedby");
  $("erro-form").textContent = texto;
  if (campo) {
    campo.setAttribute("aria-invalid", "true");
    campo.setAttribute("aria-describedby", "erro-form");
    campo.focus();
  }
}

function criarElemento(tag, texto, classe) {
  const elemento = document.createElement(tag);
  if (texto !== undefined) elemento.textContent = texto;
  if (classe) elemento.className = classe;
  return elemento;
}

function sincronizarFiltros() {
  $("inicio").value = filtro.inicio;
  $("fim").value = filtro.fim;
  $("setor-filtro").value = filtro.setor;
  $("material-filtro").value = filtro.material;
}

function atualizarOpcoesDeSetor() {
  const setores = new Map();
  for (const { setor } of registros) {
    const chave = dados.chaveSetor(setor);
    if (!setores.has(chave)) setores.set(chave, setor);
  }
  const ordenados = [...setores].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const selecionado = $("setor-filtro").value;

  $("setor-filtro").replaceChildren(new Option("Todos os setores", ""));
  $("setores-sugeridos").replaceChildren();
  for (const [chave, nome] of ordenados) {
    $("setor-filtro").append(new Option(nome, chave));
    $("setores-sugeridos").append(new Option(nome, nome));
  }
  $("setor-filtro").value = setores.has(selecionado) ? selecionado : "";
  if (filtro.setor && !setores.has(filtro.setor)) filtro = { ...filtro, setor: "" };
}

function mostrarDias(dias, pico) {
  const lista = $("dias");
  lista.replaceChildren();
  lista.hidden = dias.length === 0;
  if (dias.length > 8) lista.tabIndex = 0;
  else lista.removeAttribute("tabindex");
  for (const dia of dias) {
    const linha = criarElemento("li", undefined, dia === pico ? "barra pico" : "barra");
    const trilho = criarElemento("span", undefined, "trilho");
    trilho.setAttribute("aria-hidden", "true");
    const preenchimento = criarElemento("span", undefined, "preenchimento");
    preenchimento.style.width = `${dia.total / pico.total * 100}%`;
    trilho.append(preenchimento);
    linha.append(criarElemento("span", dados.formatarData(dia.data)), trilho,
      criarElemento("strong", dados.formatarQuantidade(dia.total)));
    lista.append(linha);
  }
  $("sem-dias").hidden = dias.length > 0;
}

function mostrarTotais(id, grupos) {
  const lista = $(id);
  lista.replaceChildren();
  for (const { nome, total } of grupos) {
    const linha = criarElemento("li");
    linha.append(criarElemento("span", nome), criarElemento("strong", dados.formatarQuantidade(total)));
    lista.append(linha);
  }
}

function criarCelula(rotulo, conteudo, classe) {
  const celula = criarElemento("td", undefined, classe);
  celula.setAttribute("role", "cell");
  const etiqueta = criarElemento("span", rotulo, "rotulo-celula");
  etiqueta.setAttribute("aria-hidden", "true");
  celula.append(etiqueta, typeof conteudo === "string" ? criarElemento("span", conteudo) : conteudo);
  return celula;
}

function mostrarRegistros(filtrados) {
  const corpo = $("registros");
  const foco = corpo.contains(document.activeElement) ? document.activeElement.dataset : null;
  let proximoFoco;
  corpo.replaceChildren();
  for (const registro of filtrados) {
    const linha = criarElemento("tr");
    linha.setAttribute("role", "row");
    const botoes = criarElemento("div", undefined, "acoes-linha");
    const editar = criarElemento("button", "Editar", "acao-linha");
    const remover = criarElemento("button", "Excluir", "acao-linha remover");
    const descricao = `${registro.material} no setor ${registro.setor} em ${dados.formatarData(registro.data)}`;
    editar.setAttribute("aria-label", `Editar lançamento de ${descricao}`);
    remover.setAttribute("aria-label", `Excluir lançamento de ${descricao}`);
    editar.dataset.registro = remover.dataset.registro = registro.id;
    editar.dataset.acao = "editar";
    remover.dataset.acao = "excluir";
    if (foco?.registro === registro.id) proximoFoco = foco.acao === "editar" ? editar : remover;
    editar.addEventListener("click", () => editarRegistro(registro));
    remover.addEventListener("click", () => excluirRegistro(registro));
    botoes.append(editar, remover);
    linha.append(
      criarCelula("Data", dados.formatarData(registro.data)),
      criarCelula("Material", registro.material),
      criarCelula("Setor", registro.setor),
      criarCelula("Motivo", registro.motivo),
      criarCelula("Perdas", dados.formatarQuantidade(registro.quantidade), "numero"),
      criarCelula("Ações", botoes),
    );
    corpo.append(linha);
  }
  $("tabela-container").hidden = filtrados.length === 0;
  $("sem-registros").hidden = filtrados.length > 0;
  $("sem-registros").textContent = registros.length
    ? "Nenhum lançamento corresponde aos filtros."
    : "Nenhum lançamento cadastrado.";
  if (foco) (proximoFoco ?? $("titulo-registros")).focus({ preventScroll: true });
}

function renderizar() {
  resumoAtual = dados.resumir(registros, filtro);
  const { filtrados, dias, setores, totaisPorMaterial, pico, total } = resumoAtual;
  const setorAtivo = Array.from($("setor-filtro").options).find((opcao) => filtro.setor && opcao.value === filtro.setor);
  const periodo = `${dados.formatarData(filtro.inicio)} a ${dados.formatarData(filtro.fim)}`;
  $("periodo-atual").textContent = [periodo, setorAtivo?.text, filtro.material].filter(Boolean).join(" · ");
  $("total").textContent = dados.formatarQuantidade(total);
  $("contagem").textContent = dados.formatarQuantidade(filtrados.length);
  $("pico").textContent = pico ? dados.formatarQuantidade(pico.total) : "Sem perdas";
  $("pico").classList.toggle("sem-pico", !pico);
  $("pico-data").textContent = pico ? dados.formatarData(pico.data) : "";
  $("exportar").disabled = dias.length === 0;
  mostrarDias(dias, pico);
  mostrarTotais("materiais", totaisPorMaterial);
  mostrarTotais("setores", setores);
  $("sem-setores").hidden = setores.length > 0;
  mostrarRegistros(filtrados);
}

async function atualizar() {
  registros = await consultarBanco("readonly", (store) => store.getAll());
  atualizarOpcoesDeSetor();
  renderizar();
}

function editarRegistro(registro) {
  if (processando) return;
  editando = registro.id;
  campos.data.value = registro.data;
  campos.material.value = registro.material;
  campos.setor.value = registro.setor;
  campos.motivo.value = registro.motivo;
  campos.quantidade.value = String(registro.quantidade);
  $("titulo-formulario").textContent = "Editar registro";
  $("salvar").textContent = "Salvar alterações";
  $("cancelar").hidden = false;
  erroNoFormulario("");
  mostrarMensagem("status-form", "");
  campos.data.focus();
}

function limparFormulario() {
  editando = null;
  form.reset();
  campos.data.value = dados.dataLocal();
  $("titulo-formulario").textContent = "Registrar perda";
  $("salvar").textContent = "Salvar registro";
  $("cancelar").hidden = true;
  erroNoFormulario("");
  mostrarMensagem("status-form", "");
}

function definirProcessamento(ocupado) {
  processando = ocupado;
  $("salvar").disabled = ocupado || !bancoDisponivel;
  $("salvar-backup").disabled = ocupado || !bancoDisponivel || registros.length === 0;
  $("restaurar-backup").disabled = ocupado || !bancoDisponivel;
  $("cancelar").disabled = ocupado;
}

async function salvarRegistro(evento) {
  evento.preventDefault();
  if (processando || !bancoDisponivel) return;
  erroNoFormulario("");
  mostrarMensagem("status-form", "");

  const setor = dados.nomeSetor(campos.setor.value);
  const material = campos.material.value;
  const quantidade = dados.lerQuantidade(campos.quantidade.value);
  if (!setor) {
    erroNoFormulario("Informe o setor da perda.", campos.setor);
    return;
  }
  if (!dados.materiais.includes(material)) {
    erroNoFormulario("Selecione o material da perda.", campos.material);
    return;
  }
  if (quantidade === null) {
    erroNoFormulario("Informe um número inteiro maior que zero, como 5.", campos.quantidade);
    return;
  }

  const registro = {
    id: editando ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
    data: campos.data.value,
    material,
    motivo: campos.motivo.value,
    setor,
    quantidade,
  };
  definirProcessamento(true);
  try {
    if (editando) {
      const existente = await consultarBanco("readwrite", (store) => {
        const consulta = store.get(registro.id);
        consulta.onsuccess = () => {
          if (consulta.result) store.put(registro);
        };
        return consulta;
      });
      if (!existente) {
        erroNoFormulario("Este registro foi excluído. Cancele a edição para continuar.");
        return;
      }
    } else {
      await consultarBanco("readwrite", (store) => store.add(registro));
    }
    limparFormulario();
    await atualizar();
    const estaVisivel = resumoAtual.filtrados.some(({ id }) => id === registro.id);
    mostrarMensagem("status-form", estaVisivel ? "Registro salvo." : "Registro salvo. Ajuste os filtros para encontrá-lo.");
    campos.quantidade.focus({ preventScroll: true });
  } catch {
    erroNoFormulario("O navegador encontrou um erro ao salvar ou atualizar o painel.");
  } finally {
    definirProcessamento(false);
  }
}

async function excluirRegistro(registro) {
  if (processando || !confirm(`Excluir o lançamento de ${registro.material} no setor ${registro.setor}?`)) return;
  definirProcessamento(true);
  try {
    await consultarBanco("readwrite", (store) => store.delete(registro.id));
    if (editando === registro.id) limparFormulario();
    await atualizar();
    mostrarMensagem("aviso-dados", "Registro excluído.");
  } catch {
    mostrarMensagem("aviso-dados", "O navegador encontrou um erro ao excluir ou atualizar o painel.", true);
  } finally {
    definirProcessamento(false);
  }
}

function aplicarFiltros(evento) {
  evento.preventDefault();
  const { inicio, fim, setor, material } = formFiltros.elements;
  if (inicio.value > fim.value) {
    mostrarMensagem("erro-filtros", "A data final precisa ser igual ou posterior à data inicial.", true);
    fim.setAttribute("aria-invalid", "true");
    fim.focus();
    return;
  }
  filtro = { inicio: inicio.value, fim: fim.value, setor: setor.value, material: material.value };
  mostrarMensagem("erro-filtros", "", true);
  fim.removeAttribute("aria-invalid");
  renderizar();
  const quantidade = resumoAtual.filtrados.length;
  $("status-filtros").textContent = quantidade === 1 ? "1 lançamento encontrado." : `${dados.formatarQuantidade(quantidade)} lançamentos encontrados.`;
}

function baixarArquivo(conteudo, tipo, nome) {
  const arquivo = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(arquivo);
  const link = criarElemento("a");
  link.href = url;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baixarCSV() {
  if (!resumoAtual?.dias.length) return;
  baixarArquivo(`\uFEFF${dados.exportarTotais(resumoAtual.dias)}`, "text/csv;charset=utf-8",
    `controle-de-disperdicio-bba_${filtro.inicio}_${filtro.fim}.csv`);
}

async function salvarBackup() {
  if (processando || !bancoDisponivel) return;
  definirProcessamento(true);
  try {
    const todos = await consultarBanco("readonly", (store) => store.getAll());
    baixarArquivo(dados.gerarBackup(todos), "application/json;charset=utf-8",
      `backup-controle-de-disperdicio-bba_${dados.dataLocal()}.json`);
    mostrarMensagem("aviso-dados", "Backup gerado.");
  } catch {
    mostrarMensagem("aviso-dados", "O navegador não conseguiu gerar o backup.", true);
  } finally {
    definirProcessamento(false);
  }
}

async function restaurarBackup(evento) {
  const [arquivo] = evento.target.files;
  evento.target.value = "";
  if (!arquivo || processando || !bancoDisponivel) return;

  definirProcessamento(true);
  try {
    const lancamentos = dados.lerBackup(await arquivo.text());
    let recuperados = 0;
    await consultarBanco("readwrite", (store) => {
      const chaves = store.getAllKeys();
      chaves.onsuccess = () => {
        const existentes = new Set(chaves.result);
        for (const registro of lancamentos) {
          if (!existentes.has(registro.id)) {
            store.add(registro);
            recuperados += 1;
          }
        }
      };
      return chaves;
    });
    await atualizar();
    if (recuperados === 0) {
      mostrarMensagem("aviso-dados", "O backup não contém lançamentos novos para recuperar.");
    } else if (recuperados === 1) {
      mostrarMensagem("aviso-dados", "1 lançamento recuperado.");
    } else {
      mostrarMensagem("aviso-dados", `${dados.formatarQuantidade(recuperados)} lançamentos recuperados.`);
    }
  } catch (erro) {
    mostrarMensagem("aviso-dados", erro instanceof dados.ErroBackup ? erro.message : "O navegador não conseguiu restaurar o backup.", true);
  } finally {
    definirProcessamento(false);
  }
}

async function iniciar() {
  definirProcessamento(true);
  for (const material of dados.materiais) {
    campos.material.append(new Option(material, material));
    $("material-filtro").append(new Option(material, material));
  }
  for (const motivo of dados.motivos) {
    campos.motivo.append(new Option(motivo, motivo));
  }
  sincronizarFiltros();
  limparFormulario();
  try {
    await atualizar();
    bancoDisponivel = true;
  } catch {
    mostrarMensagem("aviso", "O navegador bloqueou o armazenamento local. Abra o painel em uma janela comum ou siga as instruções do README.", true);
  } finally {
    definirProcessamento(false);
  }
}

form.addEventListener("submit", salvarRegistro);
form.addEventListener("input", (evento) => {
  if (evento.target.getAttribute("aria-invalid") === "true") erroNoFormulario("");
});
formFiltros.addEventListener("submit", aplicarFiltros);
formFiltros.addEventListener("input", () => {
  formFiltros.elements.fim.removeAttribute("aria-invalid");
  mostrarMensagem("erro-filtros", "", true);
});
$("salvar-backup").addEventListener("click", salvarBackup);
$("restaurar-backup").addEventListener("click", () => $("arquivo-backup").click());
$("arquivo-backup").addEventListener("change", restaurarBackup);
$("exportar").addEventListener("click", baixarCSV);
$("cancelar").addEventListener("click", () => {
  limparFormulario();
  campos.data.focus();
});
window.addEventListener("focus", () => {
  if (bancoDisponivel && !processando) {
    atualizar().then(() => {
      if (!processando) definirProcessamento(false);
    }).catch(() => mostrarMensagem("aviso", "O navegador não conseguiu atualizar o painel.", true));
  }
});
iniciar();
