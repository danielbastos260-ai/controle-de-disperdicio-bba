"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { materiais, lerQuantidade, resumir, exportarTotais, gerarBackup, lerBackup, ErroBackup } = require("../dados.js");

const registros = [
  { data: "2026-12-08", setor: "Produção", material: "Chips de aço", quantidade: 31 },
  { data: "2026-12-09", setor: "Produção", material: "Lã de aço", quantidade: 12 },
  { data: "2026-12-09", setor: "Estoque", material: "Pó de aço", quantidade: 7 },
  { data: "2026-12-10", setor: " produção ", material: "Lã de aço", quantidade: 3 },
  { data: "2026-12-10", setor: "Produção", material: "Chips de aço", quantidade: 4 },
  { data: "2026-12-10", setor: "Estoque", material: "Chips de aço", quantidade: 2 },
];

test("oferece as três classificações e aceita contagens inteiras positivas", () => {
  assert.deepEqual(materiais, ["Lã de aço", "Pó de aço", "Chips de aço"]);
  assert.equal(lerQuantidade(" 42 "), 42);
  assert.equal(lerQuantidade("1"), 1);
});

test("rejeita contagens zeradas, negativas, decimais e monetárias", () => {
  for (const entrada of ["", "0", "-1", "1,5", "4.50", "R$ 10", "1e3"]) {
    assert.equal(lerQuantidade(entrada), null, entrada);
  }
});

test("soma quantidades por dia e material, incluindo as duas pontas do intervalo", () => {
  const resumo = resumir(registros, { inicio: "2026-12-09", fim: "2026-12-10", setor: "", material: "" });

  assert.equal(resumo.total, 28);
  assert.equal(resumo.filtrados.length, 5);
  assert.deepEqual(resumo.dias.map(({ data, total }) => ({ data, total })), [
    { data: "2026-12-10", total: 9 },
    { data: "2026-12-09", total: 19 },
  ]);
  assert.equal(resumo.pico.data, "2026-12-09");
  assert.equal(resumo.pico.total, 19);
  assert.deepEqual(resumo.totaisPorMaterial, [
    { nome: "Lã de aço", total: 15 },
    { nome: "Pó de aço", total: 7 },
    { nome: "Chips de aço", total: 6 },
  ]);
  assert.deepEqual(resumo.setores.map(({ total }) => total), [19, 9]);
  assert.equal(exportarTotais(resumo.dias),
    "Data;Lã de aço;Pó de aço;Chips de aço;Total de perdas\r\n10/12/2026;3;0;6;9\r\n09/12/2026;12;7;0;19\r\n");
});

test("combina material e setor no painel e no CSV", () => {
  const resumo = resumir(registros, {
    inicio: "2026-12-09", fim: "2026-12-10", setor: "produção", material: "Chips de aço",
  });

  assert.equal(resumo.total, 4);
  assert.equal(resumo.filtrados.length, 1);
  assert.deepEqual(resumo.totaisPorMaterial, [{ nome: "Chips de aço", total: 4 }]);
  assert.equal(exportarTotais(resumo.dias),
    "Data;Lã de aço;Pó de aço;Chips de aço;Total de perdas\r\n10/12/2026;0;0;4;4\r\n");
});

test("retorna totais zerados quando o filtro deixa o período vazio", () => {
  const resumo = resumir(registros, { inicio: "2026-12-11", fim: "2026-12-11", setor: "", material: "" });

  assert.equal(resumo.total, 0);
  assert.equal(resumo.pico, null);
  assert.deepEqual(resumo.dias, []);
});

test("recupera todos os campos dos lançamentos exportados", () => {
  const lancamentos = registros.map((registro, indice) => ({
    ...registro, id: String(indice), motivo: "Avaria", setor: registro.setor.trim(),
  }));

  assert.deepEqual(lerBackup(gerarBackup(lancamentos)), lancamentos);
});

test("rejeita backups incompatíveis e lançamentos com campos inválidos ou IDs duplicados", () => {
  const valido = { ...registros[0], id: "42", motivo: "Avaria" };

  for (const arquivo of ["{", "null", '{"formato":"desperdicio-diario","versao":2,"lancamentos":[]}']) {
    assert.throws(() => lerBackup(arquivo), ErroBackup);
  }

  assert.throws(() => lerBackup(gerarBackup([valido, valido])), /duplicado/);
  assert.throws(() => lerBackup(gerarBackup([valido, { ...valido, id: "43", data: "2026-02-30" }])),
    /lançamento 2.*inválidos/);
  assert.throws(() => lerBackup(gerarBackup([{ ...valido, quantidade: "3" }])), /dados inválidos/);
  assert.throws(() => lerBackup(gerarBackup([{ ...valido, material: "Outro" }])), /dados inválidos/);
});
