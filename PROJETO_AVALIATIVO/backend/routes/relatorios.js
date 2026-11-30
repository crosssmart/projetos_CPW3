const express = require('express');
const PDFDocument = require('pdfkit');
const db = require('../db');
const { estaAutenticado, autorizaPerfil } = require('./auth');

const router = express.Router();

// Cores institucionais
const COR_PRIMARIA = '#2c3e50';
const COR_SECUNDARIA = '#27ae60';
const COR_CINZA = '#7f8c8d';
const COR_LINHA = '#ecf0f1';

// ============================================================
// Helper: desenha o cabeçalho oficial no PDF
// ============================================================
function desenharCabecalho(doc, titulo, subtitulo) {
  // Faixa superior
  doc.rect(0, 0, doc.page.width, 80).fill(COR_PRIMARIA);

  doc.fillColor('white')
    .fontSize(18)
    .font('Helvetica-Bold')
    .text('REFEITÓRIO UNIVERSITÁRIO', 40, 22, { align: 'left' });

  doc.fontSize(10)
    .font('Helvetica')
    .text('Sistema de Gestão do Refeitório Acadêmico', 40, 48, { align: 'left' });

  // Título do relatório
  doc.fillColor(COR_PRIMARIA)
    .fontSize(16)
    .font('Helvetica-Bold')
    .text(titulo, 40, 100);

  doc.fillColor(COR_CINZA)
    .fontSize(10)
    .font('Helvetica')
    .text(subtitulo, 40, 122);

  // Linha separadora
  doc.moveTo(40, 142).lineTo(doc.page.width - 40, 142).stroke(COR_SECUNDARIA);

  return 160; // Y inicial para a tabela
}

// ============================================================
// Helper: desenha tabela com cabeçalho e linhas
// ============================================================
function desenharTabela(doc, y, colunas, linhas) {
  const margemEsq = 40;
  const larguraTotal = doc.page.width - 80;
  const alturaLinha = 22;
  const alturaCabecalho = 24;

  // Larguras proporcionais
  const larguras = colunas.map(c => (c.largura / 100) * larguraTotal);

  // Cabeçalho
  doc.rect(margemEsq, y, larguraTotal, alturaCabecalho).fill(COR_PRIMARIA);

  let x = margemEsq;
  doc.fillColor('white').fontSize(9).font('Helvetica-Bold');
  colunas.forEach((col, i) => {
    doc.text(col.titulo, x + 4, y + 7, {
      width: larguras[i] - 8,
      align: col.align || 'left'
    });
    x += larguras[i];
  });

  y += alturaCabecalho;

  // Linhas
  doc.font('Helvetica').fontSize(9);
  linhas.forEach((linha, idx) => {
    // Fundo alternado
    if (idx % 2 === 0) {
      doc.rect(margemEsq, y, larguraTotal, alturaLinha).fill('#f8f9fa');
    }

    x = margemEsq;
    doc.fillColor('#2c3e50');
    linha.forEach((valor, i) => {
      doc.text(String(valor ?? '-'), x + 4, y + 6, {
        width: larguras[i] - 8,
        align: colunas[i].align || 'left',
        ellipsis: true
      });
      x += larguras[i];
    });

    // Linha inferior
    doc.moveTo(margemEsq, y + alturaLinha)
      .lineTo(margemEsq + larguraTotal, y + alturaLinha)
      .strokeColor(COR_LINHA).stroke();

    y += alturaLinha;

    // Quebra de página automática
    if (y > doc.page.height - 80) {
      doc.addPage();
      y = desenharCabecalho(doc, 'Continuação...', '');
    }
  });

  return y;
}

// ============================================================
// Helper: rodapé com paginação
// ============================================================
function desenharRodape(doc) {
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    doc.fontSize(8)
      .fillColor(COR_CINZA)
      .font('Helvetica')
      .text(
        `Gerado em ${new Date().toLocaleString('pt-BR')} — Página ${i + 1} de ${paginas.count}`,
        40,
        doc.page.height - 40,
        { align: 'center', width: doc.page.width - 80 }
      );
  }
}

// ============================================================
// RELATÓRIO 1: Consumo diário
// GET /api/relatorios/consumo-diario.pdf?data=YYYY-MM-DD
// ============================================================
router.get('/consumo-diario.pdf',
  estaAutenticado,
  autorizaPerfil('admin', 'nutricionista'),
  (req, res) => {
    const data = req.query.data || new Date().toISOString().slice(0, 10);

    // Buscar refeições do dia
    const refeicoes = db.prepare(`
      SELECT c.tipo, c.prato_principal, c.acompanhamentos,
             COUNT(r.id) AS total_reservas,
             SUM(CASE WHEN r.status = 'consumida' THEN 1 ELSE 0 END) AS consumidas,
             SUM(CASE WHEN r.status = 'confirmada' THEN 1 ELSE 0 END) AS confirmadas,
             SUM(CASE WHEN r.status = 'cancelada' THEN 1 ELSE 0 END) AS canceladas
      FROM cardapio c
      LEFT JOIN reservas r ON r.cardapio_id = c.id
      WHERE c.data = ?
      GROUP BY c.id
    `).all(data);

    // Estatísticas gerais
    const totalReservas = refeicoes.reduce((s, r) => s + r.total_reservas, 0);
    const totalConsumidas = refeicoes.reduce((s, r) => s + r.consumidas, 0);

    // Criar PDF
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=consumo-diario-${data}.pdf`);
    doc.pipe(res);

    let y = desenharCabecalho(
      doc,
      'RELATÓRIO DE CONSUMO DIÁRIO',
      `Data de referência: ${data.split('-').reverse().join('/')}`
    );

    // Cards de resumo
    const cardY = y;
    const cardW = (doc.page.width - 80) / 3;
    const cards = [
      { label: 'Total de Reservas', valor: totalReservas, cor: COR_PRIMARIA },
      { label: 'Refeições Consumidas', valor: totalConsumidas, cor: COR_SECUNDARIA },
      {
        label: 'Taxa de Comparecimento',
        valor: totalReservas ? Math.round((totalConsumidas / totalReservas) * 100) + '%' : '0%',
        cor: '#e67e22'
      }
    ];

    cards.forEach((c, i) => {
      const x = 40 + i * cardW;
      doc.rect(x, cardY, cardW - 10, 60).fill('#f8f9fa').stroke(COR_LINHA);
      doc.fillColor(COR_CINZA).fontSize(8).font('Helvetica')
        .text(c.label, x + 10, cardY + 10, { width: cardW - 30 });
      doc.fillColor(c.cor).fontSize(20).font('Helvetica-Bold')
        .text(String(c.valor), x + 10, cardY + 28, { width: cardW - 30 });
    });

    y += 80;

    // Tabela de refeições
    doc.fillColor(COR_PRIMARIA).fontSize(11).font('Helvetica-Bold')
      .text('Detalhamento por Refeição', 40, y);
    y += 20;

    const colunas = [
      { titulo: 'Tipo', largura: 12, align: 'left' },
      { titulo: 'Prato Principal', largura: 34, align: 'left' },
      { titulo: 'Reservas', largura: 13, align: 'center' },
      { titulo: 'Consumidas', largura: 13, align: 'center' },
      { titulo: 'Confirmadas', largura: 14, align: 'center' },
      { titulo: 'Canceladas', largura: 14, align: 'center' }
    ];

    const linhas = refeicoes.length
      ? refeicoes.map(r => [
        r.tipo === 'almoco' ? 'Almoço' : 'Janta',
        r.prato_principal,
        r.total_reservas,
        r.consumidas,
        r.confirmadas,
        r.canceladas
      ])
      : [['—', 'Nenhuma refeição cadastrada para esta data', '—', '—', '—', '—']];

    y = desenharTabela(doc, y, colunas, linhas);

    // Rodapé
    desenharRodape(doc);
    doc.end();
  }
);

// ============================================================
// RELATÓRIO 2: Consumo mensal
// GET /api/relatorios/consumo-mensal.pdf?mes=YYYY-MM
// ============================================================
router.get('/consumo-mensal.pdf',
  estaAutenticado,
  autorizaPerfil('admin', 'nutricionista'),
  (req, res) => {
    const mes = req.query.mes || new Date().toISOString().slice(0, 7);
    const inicio = `${mes}-01`;
    const fim = `${mes}-31`;

    // Consumo por dia
    const porDia = db.prepare(`
      SELECT c.data,
             COUNT(r.id) AS total,
             SUM(CASE WHEN r.status = 'consumida' THEN 1 ELSE 0 END) AS consumidas
      FROM cardapio c
      LEFT JOIN reservas r ON r.cardapio_id = c.id
      WHERE c.data BETWEEN ? AND ?
      GROUP BY c.data
      ORDER BY c.data ASC
    `).all(inicio, fim);

    // Consumo por tipo
    const porTipo = db.prepare(`
      SELECT c.tipo,
             COUNT(r.id) AS total,
             SUM(CASE WHEN r.status = 'consumida' THEN 1 ELSE 0 END) AS consumidas
      FROM cardapio c
      LEFT JOIN reservas r ON r.cardapio_id = c.id
      WHERE c.data BETWEEN ? AND ?
      GROUP BY c.tipo
    `).all(inicio, fim);

    // Satisfação média
    const satisfacao = db.prepare(`
      SELECT ROUND(AVG(a.nota), 2) AS media, COUNT(*) AS total
      FROM avaliacoes a
      JOIN reservas r ON r.id = a.reserva_id
      JOIN cardapio c ON c.id = r.cardapio_id
      WHERE c.data BETWEEN ? AND ?
    `).get(inicio, fim);

    // Top 5 pratos mais reservados
    const topPratos = db.prepare(`
      SELECT c.prato_principal, COUNT(r.id) AS total
      FROM cardapio c
      LEFT JOIN reservas r ON r.cardapio_id = c.id
      WHERE c.data BETWEEN ? AND ?
      GROUP BY c.prato_principal
      ORDER BY total DESC
      LIMIT 5
    `).all(inicio, fim);

    const totalReservas = porDia.reduce((s, d) => s + d.total, 0);
    const totalConsumidas = porDia.reduce((s, d) => s + d.consumidas, 0);

    // Criar PDF
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=consumo-mensal-${mes}.pdf`);
    doc.pipe(res);

    const [ano, mesNum] = mes.split('-');
    const mesNome = new Date(ano, mesNum - 1).toLocaleString('pt-BR', { month: 'long' });

    let y = desenharCabecalho(
      doc,
      'RELATÓRIO DE CONSUMO MENSAL',
      `Período: ${mesNome.charAt(0).toUpperCase() + mesNome.slice(1)} de ${ano}`
    );

    // Cards resumo
    const cardW = (doc.page.width - 80) / 4;
    const cards = [
      { label: 'Total Reservas', valor: totalReservas, cor: COR_PRIMARIA },
      { label: 'Consumidas', valor: totalConsumidas, cor: COR_SECUNDARIA },
      { label: 'Satisfação Média', valor: satisfacao.media || '—', cor: '#e67e22' },
      { label: 'Avaliações', valor: satisfacao.total, cor: '#8e44ad' }
    ];

    cards.forEach((c, i) => {
      const x = 40 + i * cardW;
      doc.rect(x, y, cardW - 10, 60).fill('#f8f9fa').stroke(COR_LINHA);
      doc.fillColor(COR_CINZA).fontSize(8).font('Helvetica')
        .text(c.label, x + 10, y + 10, { width: cardW - 30 });
      doc.fillColor(c.cor).fontSize(18).font('Helvetica-Bold')
        .text(String(c.valor), x + 10, y + 28, { width: cardW - 30 });
    });

    y += 80;

    // Tabela por tipo
    doc.fillColor(COR_PRIMARIA).fontSize(11).font('Helvetica-Bold')
      .text('Consumo por Tipo de Refeição', 40, y);
    y += 20;

    y = desenharTabela(doc, y, [
      { titulo: 'Tipo', largura: 30 },
      { titulo: 'Reservas', largura: 20, align: 'center' },
      { titulo: 'Consumidas', largura: 20, align: 'center' },
      { titulo: 'Taxa', largura: 30, align: 'center' }
    ], porTipo.map(t => [
      t.tipo === 'almoco' ? 'Almoço' : 'Janta',
      t.total,
      t.consumidas,
      t.total ? Math.round((t.consumidas / t.total) * 100) + '%' : '0%'
    ]));

    y += 20;

    // Top 5 pratos
    doc.fillColor(COR_PRIMARIA).fontSize(11).font('Helvetica-Bold')
      .text('Top 5 Pratos Mais Reservados', 40, y);
    y += 20;

    y = desenharTabela(doc, y, [
      { titulo: '#', largura: 8, align: 'center' },
      { titulo: 'Prato', largura: 72 },
      { titulo: 'Reservas', largura: 20, align: 'center' }
    ], topPratos.map((p, i) => [i + 1, p.prato_principal, p.total]));

    // Rodapé
    desenharRodape(doc);
    doc.end();
  }
);

module.exports = router;