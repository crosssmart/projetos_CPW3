const express = require('express');
const db = require('../db');
const { estaAutenticado, autorizaPerfil } = require('./auth');

const router = express.Router();

// Todas as rotas exigem admin
router.use(estaAutenticado, autorizaPerfil('admin'));

// ============================================================
// LISTAR usuários (com filtros opcionais)
// GET /api/usuarios?perfil=aluno&q=nome
// ============================================================
router.get('/', (req, res) => {
  const { perfil, q } = req.query;

  let sql = 'SELECT id, nome, email, foto_url, perfil, ativo, criado_em FROM usuarios WHERE 1=1';
  const params = [];

  if (perfil && ['aluno', 'nutricionista', 'admin'].includes(perfil)) {
    sql += ' AND perfil = ?';
    params.push(perfil);
  }

  if (q) {
    sql += ' AND (nome LIKE ? OR email LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }

  sql += ' ORDER BY nome ASC';

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

// ============================================================
// BUSCAR um usuário
// GET /api/usuarios/:id
// ============================================================
router.get('/:id', (req, res) => {
  const usuario = db.prepare(
    'SELECT id, nome, email, foto_url, perfil, ativo, criado_em FROM usuarios WHERE id = ?'
  ).get(req.params.id);

  if (!usuario) return res.status(404).json({ error: 'Usuário não encontrado' });
  res.json(usuario);
});

// ============================================================
// ATUALIZAR perfil de um usuário
// PATCH /api/usuarios/:id/perfil
// body: { perfil: 'aluno' | 'nutricionista' | 'admin' }
// ============================================================
router.patch('/:id/perfil', (req, res) => {
  const { perfil } = req.body;

  if (!['aluno', 'nutricionista', 'admin'].includes(perfil)) {
    return res.status(400).json({ error: 'Perfil inválido' });
  }

  // Impede o admin de rebaixar a si mesmo (evita ficar sem admin)
  if (Number(req.params.id) === req.user.id && perfil !== 'admin') {
    return res.status(400).json({ error: 'Você não pode remover seu próprio perfil de admin' });
  }

  const info = db.prepare('UPDATE usuarios SET perfil = ? WHERE id = ?')
    .run(perfil, req.params.id);

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Usuário não encontrado' });
  }

  res.json({ ok: true, id: Number(req.params.id), perfil });
});

// ============================================================
// ATIVAR / DESATIVAR usuário
// PATCH /api/usuarios/:id/ativo
// body: { ativo: 0 | 1 }
// ============================================================
router.patch('/:id/ativo', (req, res) => {
  const ativo = req.body.ativo ? 1 : 0;

  if (Number(req.params.id) === req.user.id && ativo === 0) {
    return res.status(400).json({ error: 'Você não pode desativar a si mesmo' });
  }

  const info = db.prepare('UPDATE usuarios SET ativo = ? WHERE id = ?')
    .run(ativo, req.params.id);

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Usuário não encontrado' });
  }

  res.json({ ok: true, id: Number(req.params.id), ativo });
});

// ============================================================
// DELETAR usuário (hard delete, com cascade em reservas/avaliações)
// DELETE /api/usuarios/:id
// ============================================================
router.delete('/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'Você não pode excluir a si mesmo' });
  }

  const info = db.prepare('DELETE FROM usuarios WHERE id = ?').run(req.params.id);

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Usuário não encontrado' });
  }

  res.json({ ok: true });
});

module.exports = router;