const express = require('express');
const db = require('../db');
const { estaAutenticado, autorizaPerfil } = require('./auth');

const router = express.Router();

// ============================================================
// LISTAR reservas
// - Aluno vê apenas as próprias
// - Admin/Nutri veem todas (com filtros opcionais)
// GET /api/reservas?status=confirmada&cardapio_id=5
// ============================================================
router.get('/', estaAutenticado, (req, res) => {
  const { status, cardapio_id, usuario_id } = req.query;

  let sql = `
    SELECT r.*,
           u.nome AS aluno_nome,
           u.email AS aluno_email,
           c.data AS cardapio_data,
           c.tipo AS cardapio_tipo,
           c.prato_principal
    FROM reservas r
    JOIN usuarios u ON u.id = r.usuario_id
    JOIN cardapio c ON c.id = r.cardapio_id
    WHERE 1=1
  `;
  const params = [];

  // Aluno só vê as próprias
  if (req.user.perfil === 'aluno') {
    sql += ' AND r.usuario_id = ?';
    params.push(req.user.id);
  } else {
    if (usuario_id) { sql += ' AND r.usuario_id = ?'; params.push(usuario_id); }
  }

  if (status && ['confirmada', 'cancelada', 'consumida'].includes(status)) {
    sql += ' AND r.status = ?';
    params.push(status);
  }
  if (cardapio_id) {
    sql += ' AND r.cardapio_id = ?';
    params.push(cardapio_id);
  }

  sql += ' ORDER BY r.criado_em DESC';

  res.json(db.prepare(sql).all(...params));
});

// ============================================================
// CRIAR reserva (aluno)
// POST /api/reservas
// body: { cardapio_id }
// ============================================================
router.post('/', estaAutenticado, (req, res) => {
  const { cardapio_id } = req.body;

  if (!cardapio_id) {
    return res.status(400).json({ error: 'cardapio_id é obrigatório' });
  }

  // Verifica se a refeição existe e está ativa
  const refeicao = db.prepare('SELECT * FROM cardapio WHERE id = ?').get(cardapio_id);
  if (!refeicao) return res.status(404).json({ error: 'Refeição não encontrada' });

  // Verifica se a data não é passada (só permite reservar hoje ou futuro)
  const hoje = new Date().toISOString().slice(0, 10);
  if (refeicao.data < hoje) {
    return res.status(400).json({ error: 'Não é possível reservar refeições passadas' });
  }

  // Tenta inserir (UNIQUE impede duplicata)
  try {
    const info = db.prepare(`
      INSERT INTO reservas (usuario_id, cardapio_id, status)
      VALUES (?, ?, 'confirmada')
    `).run(req.user.id, cardapio_id);

    const nova = db.prepare('SELECT * FROM reservas WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(nova);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Você já reservou esta refeição' });
    }
    throw err;
  }
});

// ============================================================
// CANCELAR reserva
// PATCH /api/reservas/:id/cancelar
// Aluno só cancela a própria; admin/nutri cancelam qualquer uma
// ============================================================
router.patch('/:id/cancelar', estaAutenticado, (req, res) => {
  const reserva = db.prepare('SELECT * FROM reservas WHERE id = ?').get(req.params.id);
  if (!reserva) return res.status(404).json({ error: 'Reserva não encontrada' });

  // Aluno só cancela a própria
  if (req.user.perfil === 'aluno' && reserva.usuario_id !== req.user.id) {
    return res.status(403).json({ error: 'Você só pode cancelar suas próprias reservas' });
  }

  if (reserva.status === 'cancelada') {
    return res.status(400).json({ error: 'Reserva já está cancelada' });
  }
  if (reserva.status === 'consumida') {
    return res.status(400).json({ error: 'Reserva já foi consumida e não pode ser cancelada' });
  }

  db.prepare("UPDATE reservas SET status = 'cancelada' WHERE id = ?").run(req.params.id);
  res.json({ ok: true, id: Number(req.params.id), status: 'cancelada' });
});

// ============================================================
// MARCAR como consumida (admin/nutri — controle de presença)
// PATCH /api/reservas/:id/consumir
// ============================================================
router.patch('/:id/consumir',
  estaAutenticado,
  autorizaPerfil('admin', 'nutricionista'),
  (req, res) => {
    const reserva = db.prepare('SELECT * FROM reservas WHERE id = ?').get(req.params.id);
    if (!reserva) return res.status(404).json({ error: 'Reserva não encontrada' });

    if (reserva.status !== 'confirmada') {
      return res.status(400).json({ error: `Reserva está "${reserva.status}" e não pode ser consumida` });
    }

    db.prepare("UPDATE reservas SET status = 'consumida' WHERE id = ?").run(req.params.id);
    res.json({ ok: true, id: Number(req.params.id), status: 'consumida' });
  }
);

// ============================================================
// DELETAR reserva (admin)
// ============================================================
router.delete('/:id',
  estaAutenticado,
  autorizaPerfil('admin'),
  (req, res) => {
    const info = db.prepare('DELETE FROM reservas WHERE id = ?').run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'Reserva não encontrada' });
    res.json({ ok: true });
  }
);

module.exports = router;