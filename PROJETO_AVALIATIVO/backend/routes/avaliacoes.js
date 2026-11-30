const express = require('express');
const db = require('../db');
const { estaAutenticado, autorizaPerfil } = require('./auth');

const router = express.Router();

// ============================================================
// LISTAR avaliações
// - Aluno vê as próprias
// - Admin/Nutri veem todas (com filtro por cardapio_id)
// GET /api/avaliacoes?cardapio_id=5
// ============================================================
router.get('/', estaAutenticado, (req, res) => {
  const { cardapio_id } = req.query;

  let sql = `
    SELECT a.*,
           r.usuario_id,
           u.nome AS aluno_nome,
           r.cardapio_id,
           c.data AS cardapio_data,
           c.tipo AS cardapio_tipo,
           c.prato_principal
    FROM avaliacoes a
    JOIN reservas r ON r.id = a.reserva_id
    JOIN usuarios u ON u.id = r.usuario_id
    JOIN cardapio c ON c.id = r.cardapio_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.perfil === 'aluno') {
    sql += ' AND r.usuario_id = ?';
    params.push(req.user.id);
  }

  if (cardapio_id) {
    sql += ' AND r.cardapio_id = ?';
    params.push(cardapio_id);
  }

  sql += ' ORDER BY a.criado_em DESC';

  res.json(db.prepare(sql).all(...params));
});

// ============================================================
// CRIAR avaliação
// POST /api/avaliacoes
// body: { reserva_id, nota (1-5), comentario? }
// Regras:
//  - Reserva deve ser do próprio usuário
//  - Reserva deve ter status 'consumida'
//  - Reserva não pode já ter avaliação
// ============================================================
router.post('/', estaAutenticado, (req, res) => {
  const { reserva_id, nota, comentario } = req.body;

  if (!reserva_id) return res.status(400).json({ error: 'reserva_id é obrigatório' });

  const notaNum = Number(nota);
  if (!Number.isInteger(notaNum) || notaNum < 1 || notaNum > 5) {
    return res.status(400).json({ error: 'Nota deve ser um inteiro entre 1 e 5' });
  }

  const reserva = db.prepare('SELECT * FROM reservas WHERE id = ?').get(reserva_id);
  if (!reserva) return res.status(404).json({ error: 'Reserva não encontrada' });

  // Aluno só avalia a própria reserva
  if (req.user.perfil === 'aluno' && reserva.usuario_id !== req.user.id) {
    return res.status(403).json({ error: 'Você só pode avaliar suas próprias reservas' });
  }

  // Só pode avaliar reservas consumidas
  if (reserva.status !== 'consumida') {
    return res.status(400).json({ error: 'Só é possível avaliar refeições já consumidas' });
  }

  // Verifica duplicidade
  const jaAvaliada = db.prepare('SELECT id FROM avaliacoes WHERE reserva_id = ?').get(reserva_id);
  if (jaAvaliada) {
    return res.status(409).json({ error: 'Esta reserva já foi avaliada' });
  }

  const info = db.prepare(`
    INSERT INTO avaliacoes (reserva_id, nota, comentario)
    VALUES (?, ?, ?)
  `).run(reserva_id, notaNum, comentario || null);

  const nova = db.prepare('SELECT * FROM avaliacoes WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(nova);
});

// ============================================================
// ATUALIZAR avaliação (só o próprio autor)
// PUT /api/avaliacoes/:id
// ============================================================
router.put('/:id', estaAutenticado, (req, res) => {
  const avaliacao = db.prepare(`
    SELECT a.*, r.usuario_id
    FROM avaliacoes a
    JOIN reservas r ON r.id = a.reserva_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!avaliacao) return res.status(404).json({ error: 'Avaliação não encontrada' });

  if (req.user.perfil === 'aluno' && avaliacao.usuario_id !== req.user.id) {
    return res.status(403).json({ error: 'Você só pode editar suas próprias avaliações' });
  }

  const notaNum = Number(req.body.nota);
  if (!Number.isInteger(notaNum) || notaNum < 1 || notaNum > 5) {
    return res.status(400).json({ error: 'Nota deve ser um inteiro entre 1 e 5' });
  }

  db.prepare('UPDATE avaliacoes SET nota = ?, comentario = ? WHERE id = ?')
    .run(notaNum, req.body.comentario || null, req.params.id);

  const atualizada = db.prepare('SELECT * FROM avaliacoes WHERE id = ?').get(req.params.id);
  res.json(atualizada);
});

// ============================================================
// DELETAR avaliação (autor ou admin)
// ============================================================
router.delete('/:id', estaAutenticado, (req, res) => {
  const avaliacao = db.prepare(`
    SELECT a.*, r.usuario_id
    FROM avaliacoes a
    JOIN reservas r ON r.id = a.reserva_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!avaliacao) return res.status(404).json({ error: 'Avaliação não encontrada' });

  const isAutor = avaliacao.usuario_id === req.user.id;
  const isAdmin = req.user.perfil === 'admin';

  if (!isAutor && !isAdmin) {
    return res.status(403).json({ error: 'Acesso negado' });
  }

  db.prepare('DELETE FROM avaliacoes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;