const express = require('express');
const db = require('../db');
const { estaAutenticado } = require('./auth');

const router = express.Router();

// ============================================================
// ESTATÍSTICAS DO DASHBOARD (RF03)
// GET /api/dashboard/stats
// ============================================================
router.get('/stats', estaAutenticado, (req, res) => {
  const hoje = new Date().toISOString().slice(0, 10);

  // Total de refeições servidas (reservas consumidas)
  const totalRefeicoes = db.prepare(`
    SELECT COUNT(*) AS c FROM reservas WHERE status = 'consumida'
  `).get().c;

  // Reservas confirmadas (para hoje)
  const reservasHoje = db.prepare(`
    SELECT COUNT(*) AS c FROM reservas r
    JOIN cardapio c ON c.id = r.cardapio_id
    WHERE c.data = ? AND r.status = 'confirmada'
  `).get(hoje).c;

  // Taxa de satisfação (média das notas)
  const mediaNotas = db.prepare(`
    SELECT ROUND(AVG(nota), 2) AS media, COUNT(*) AS total FROM avaliacoes
  `).get();

  const taxaSatisfacao = mediaNotas.media
    ? Math.round((mediaNotas.media / 5) * 100)
    : 0;

  // Prato do dia (almoço de hoje)
  const pratoDoDia = db.prepare(`
    SELECT prato_principal, acompanhamentos FROM cardapio
    WHERE data = ? AND tipo = 'almoco'
  `).get(hoje);

  // Total de alunos ativos
  const totalAlunos = db.prepare(`
    SELECT COUNT(*) AS c FROM usuarios WHERE perfil = 'aluno' AND ativo = 1
  `).get().c;

  // Reservas por status (para gráfico de pizza)
  const reservasPorStatus = db.prepare(`
    SELECT status, COUNT(*) AS total FROM reservas GROUP BY status
  `).all();

  // Consumo dos últimos 7 dias (para gráfico de linha)
  const consumo7dias = db.prepare(`
    SELECT c.data, COUNT(*) AS total
    FROM reservas r
    JOIN cardapio c ON c.id = r.cardapio_id
    WHERE r.status = 'consumida'
      AND c.data >= date('now', '-7 days')
    GROUP BY c.data
    ORDER BY c.data ASC
  `).all();

  // Satisfação por tipo de refeição (almoco vs janta)
  const satisfacaoPorTipo = db.prepare(`
    SELECT c.tipo, ROUND(AVG(a.nota), 2) AS media
    FROM avaliacoes a
    JOIN reservas r ON r.id = a.reserva_id
    JOIN cardapio c ON c.id = r.cardapio_id
    GROUP BY c.tipo
  `).all();

  res.json({
    totalRefeicoes,
    reservasHoje,
    taxaSatisfacao,
    mediaNotas: mediaNotas.media || 0,
    totalAvaliacoes: mediaNotas.total,
    pratoDoDia: pratoDoDia || null,
    totalAlunos,
    reservasPorStatus,
    consumo7dias,
    satisfacaoPorTipo
  });
});

// ============================================================
// MINHAS RESERVAS (para o card do aluno)
// GET /api/dashboard/minhas-reservas
// ============================================================
router.get('/minhas-reservas', estaAutenticado, (req, res) => {
  const reservas = db.prepare(`
    SELECT r.*, c.data, c.tipo, c.prato_principal
    FROM reservas r
    JOIN cardapio c ON c.id = r.cardapio_id
    WHERE r.usuario_id = ?
    ORDER BY c.data DESC
    LIMIT 10
  `).all(req.user.id);

  res.json(reservas);
});

module.exports = router;