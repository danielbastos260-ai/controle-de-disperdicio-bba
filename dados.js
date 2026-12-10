"use strict";

const DadosDesperdicio = (() => {
  const materiais = Object.freeze(["Lã de aço", "Pó de aço", "Chips de aço"]);
  const motivos = Object.freeze([
    "Avaria", "Erro de produção", "Falha de armazenamento", "Sobra de processo", "Vencimento", "Outro",
  ]);
  const inteiro = new Intl.NumberFormat("pt-BR");
  class ErroBackup extends Error {}

  function lerQuantidade(texto) {
    const digitos = texto.trim();
    if (!/^[0-9]{1,9}$/.test(digitos)) return null;
    const quantidade = Number(digitos);
    return quantidade > 0 ? quantidade : null;
  }

  function dataLocal(data = new Date()) {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  }

  function formatarData(data) {
    const [ano, mes, dia] = data.split("-");
    return `${dia}/${mes}/${ano}`;
  }

  function formatarQuantidade(quantidade) {
    return inteiro.format(quantidade);
  }

  function nomeSetor(texto) {
    return texto.trim().replace(/\s+/g, " ");
  }

  function chaveSetor(texto) {
    return nomeSetor(texto).toLocaleLowerCase("pt-BR");
  }

  function resumir(registros, filtro) {
    const filtrados = registros.filter((registro) => (
      registro.data >= filtro.inicio && registro.data <= filtro.fim &&
      (!filtro.setor || chaveSetor(registro.setor) === filtro.setor) &&
      (!filtro.material || registro.material === filtro.material)
    ));
    filtrados.sort((a, b) => b.data.localeCompare(a.data));

    const porDia = new Map();
    const porSetor = new Map();
    const porMaterial = new Map();
    let total = 0;

    for (const registro of filtrados) {
      const { data, setor, material, quantidade } = registro;
      const dia = porDia.get(data) ?? { data, total: 0, materiais: new Map() };
      dia.total += quantidade;
      dia.materiais.set(material, (dia.materiais.get(material) ?? 0) + quantidade);
      porDia.set(data, dia);

      const chave = chaveSetor(setor);
      const grupo = porSetor.get(chave) ?? { nome: setor, total: 0 };
      grupo.total += quantidade;
      porSetor.set(chave, grupo);
      porMaterial.set(material, (porMaterial.get(material) ?? 0) + quantidade);
      total += quantidade;
    }

    const dias = [...porDia.values()];
    const setores = [...porSetor.values()].sort((a, b) => b.total - a.total);
    const totaisPorMaterial = materiais.filter((nome) => !filtro.material || nome === filtro.material)
      .map((nome) => ({ nome, total: porMaterial.get(nome) ?? 0 }));
    const pico = dias.reduce((maior, dia) => (
      maior === null || dia.total > maior.total ? dia : maior
    ), null);
    return { filtrados, dias, setores, totaisPorMaterial, pico, total };
  }

  function exportarTotais(dias) {
    const linhas = [["Data", ...materiais, "Total de perdas"].join(";")];
    for (const dia of dias) {
      const quantidades = materiais.map((material) => dia.materiais.get(material) ?? 0);
      linhas.push([formatarData(dia.data), ...quantidades, dia.total].join(";"));
    }
    return linhas.join("\r\n") + "\r\n";
  }

  function gerarBackup(lancamentos) {
    return JSON.stringify({ formato: "desperdicio-diario", versao: 1, lancamentos }, null, 2) + "\n";
  }

  function dataValida(data) {
    if (typeof data !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data) || data.startsWith("0000")) {
      return false;
    }
    const instante = new Date(`${data}T00:00:00Z`);
    return Number.isFinite(instante.getTime()) && instante.toISOString().slice(0, 10) === data;
  }

  function lerBackup(texto) {
    let pacote;
    try {
      pacote = JSON.parse(texto.replace(/^\uFEFF/, ""));
    } catch {
      throw new ErroBackup("O arquivo não contém um backup JSON válido.");
    }
    if (pacote?.formato !== "desperdicio-diario" || pacote.versao !== 1 || !Array.isArray(pacote.lancamentos)) {
      throw new ErroBackup("Selecione um backup gerado pelo Controle de Disperdício BBA.");
    }

    const ids = new Set();
    return pacote.lancamentos.map((registro, indice) => {
      const mensagem = `O lançamento ${indice + 1} do backup tem dados inválidos.`;
      if (!registro || typeof registro !== "object") throw new ErroBackup(mensagem);

      const { id, data, material, quantidade, motivo } = registro;
      const setor = typeof registro.setor === "string" ? nomeSetor(registro.setor) : "";
      if (
        typeof id !== "string" || !id.trim() || id.length > 100 ||
        !dataValida(data) || !materiais.includes(material) || !motivos.includes(motivo) ||
        !setor || setor.length > 50 ||
        typeof quantidade !== "number" || lerQuantidade(String(quantidade)) !== quantidade
      ) {
        throw new ErroBackup(mensagem);
      }
      if (ids.has(id)) throw new ErroBackup(`O lançamento ${indice + 1} está duplicado no backup.`);
      ids.add(id);
      return { id, data, material, quantidade, motivo, setor };
    });
  }

  return {
    materiais, motivos, lerQuantidade, dataLocal, formatarData, formatarQuantidade,
    nomeSetor, chaveSetor, resumir, exportarTotais, gerarBackup, lerBackup, ErroBackup,
  };
})();

if (typeof module !== "undefined") module.exports = DadosDesperdicio;
