const express = require('express');
const db = require('../db');
const { estaAutenticado, autorizaPerfil } = require('./auth');

const router = express.Router();

// Qualquer usuário logado pode LER; só admin/nutri podem ESCREVER
const podeEscrever = [estaAutenticado, autorizaPerfil('admin', 'nutricionista')];

// ============================================================
// LISTAR refeições (filtro por data e tipo)
// GET /api/cardapio?data=YYYY-MM-DD&tipo=almoco
// ============================================================
router.get('/', estaAutenticado, (req, res) => {
  const { data, tipo } = req.query;

  let sql = 'SELECT * FROM cardapio WHERE 1=1';
  const params = [];

  if (data) { sql += ' AND data = ?'; params.push(data); }
  if (tipo && ['almoco', 'janta'].includes(tipo)) { sql += ' AND tipo = ?'; params.push(tipo); }

  sql += ' ORDER BY data DESC, tipo ASC';

  const rows = db.prepare(sql).all(...params);

  // Deserializa tags JSON para o front consumir como array
  const parsed = rows.map(r => ({
    ...r,
    tags_alergenas: JSON.parse(r.tags_alergenas || '[]'),
    tags_dieta: JSON.parse(r.tags_dieta || '[]')
  }));

  res.json(parsed);
});

// ============================================================
// BUSCAR refeição
// ============================================================
router.get('/:id', estaAutenticado, (req, res) => {
  const row = db.prepare('SELECT * FROM cardapio WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Refeição não encontrada' });

  res.json({
    ...row,
    tags_alergenas: JSON.parse(row.tags_alergenas || '[]'),
    tags_dieta: JSON.parse(row.tags_dieta || '[]')
  });
});

// ============================================================
// CRIAR refeição
// POST /api/cardapio
// body: { data, tipo, prato_principal, acompanhamentos?, tags_alergenas?, tags_dieta? }
// ============================================================
router.post('/', podeEscrever, (req, res) => {
  const { data, tipo, prato_principal, acompanhamentos, tags_alergenas, tags_dieta } = req.body;

  // Validações
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return res.status(400).json({ error: 'Data inválida (use YYYY-MM-DD)' });
  }
  if (!['almoco', 'janta'].includes(tipo)) {
    return res.status(400).json({ error: 'Tipo deve ser "almoco" ou "janta"' });
  }
  if (!prato_principal || prato_principal.trim().length < 3) {
    return res.status(400).json({ error: 'Prato principal é obrigatório (mín. 3 caracteres)' });
  }

  // Verifica duplicidade (data + tipo)
  const existe = db.prepare('SELECT id FROM cardapio WHERE data = ? AND tipo = ?').get(data, tipo);
  if (existe) {
    return res.status(409).json({ error: `Já existe ${tipo} cadastrado para ${data}` });
  }

  const alergenos = JSON.stringify(Array.isArray(tags_alergenas) ? tags_alergenas : []);
  const dietas = JSON.stringify(Array.isArray(tags_dieta) ? tags_dieta : []);

  const info = db.prepare(`
    INSERT INTO cardapio (data, tipo, prato_principal, acompanhamentos, tags_alergenas, tags_dieta)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(data, tipo, prato_principal.trim(), acompanhamentos || null, alergenos, dietas);

  const novo = db.prepare('SELECT * FROM cardapio WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    ...novo,
    tags_alergenas: JSON.parse(novo.tags_alergenas),
    tags_dieta: JSON.parse(novo.tags_dieta)
  });
});

// ============================================================
// ATUALIZAR refeição
// PUT /api/cardapio/:id
// ============================================================
router.put('/:id', podeEscrever, (req, res) => {
  const existente = db.prepare('SELECT * FROM cardapio WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Refeição não encontrada' });

  const {
    data = existente.data,
    tipo = existente.tipo,
    prato_principal = existente.prato_principal,
    acompanhamentos = existente.acompanhamentos,
    tags_alergenas,
    tags_dieta
  } = req.body;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return res.status(400).json({ error: 'Data inválida' });
  }
  if (!['almoco', 'janta'].includes(tipo)) {
    return res.status(400).json({ error: 'Tipo inválido' });
  }

  // Se mudou data ou tipo, precisa checar duplicidade
  if (data !== existente.data || tipo !== existente.tipo) {
    const dup = db.prepare('SELECT id FROM cardapio WHERE data = ? AND tipo = ? AND id <> ?')
      .get(data, tipo, req.params.id);
    if (dup) return res.status(409).json({ error: 'Já existe refeição para esta data/tipo' });
  }

  const alergenos = tags_alergenas !== undefined
    ? JSON.stringify(Array.isArray(tags_alergenas) ? tags_alergenas : [])
    : existente.tags_alergenas;
  const dietas = tags_dieta !== undefined
    ? JSON.stringify(Array.isArray(tags_dieta) ? tags_dieta : [])
    : existente.tags_dieta;

  db.prepare(`
    UPDATE cardapio
    SET data = ?, tipo = ?, prato_principal = ?, acompanhamentos = ?, tags_alergenas = ?, tags_dieta = ?
    WHERE id = ?
  `).run(data, tipo, prato_principal, acompanhamentos, alergenos, dietas, req.params.id);

  const atualizado = db.prepare('SELECT * FROM cardapio WHERE id = ?').get(req.params.id);
  res.json({
    ...atualizado,
    tags_alergenas: JSON.parse(atualizado.tags_alergenas),
    tags_dieta: JSON.parse(atualizado.tags_dieta)
  });
});

// ============================================================
// DELETAR refeição (cascade em reservas)
// DELETE /api/cardapio/:id
// ============================================================
router.delete('/:id', podeEscrever, (req, res) => {
  const info = db.prepare('DELETE FROM cardapio WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Refeição não encontrada' });
  res.json({ ok: true });
});

module.exports = router;