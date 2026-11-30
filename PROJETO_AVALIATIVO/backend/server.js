require('dotenv').config();
const express = require('express');
const session = require('express-session');
const { SQLiteStore } = require('express-sqlite');
const passport = require('passport');
const path = require('path');

const db = require('./db');
const authRoutes = require('./routes/auth');

const app = express();

// ============================================================
// 1) MIDDLEWARES BÁSICOS
// ============================================================
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Frontend estático (fora de backend/)
app.use(express.static(path.join(__dirname, '../frontend')));

// ============================================================
// 2) SESSÃO PERSISTENTE (RF01)
//    - Store SQLite (tabela 'sessoes')
//    - Cookie HTTP-Only
//    - maxAge de 15 min (renovado a cada request)
//    - O auto-logout de 5 min é feito no front (RF02)
// ============================================================
app.use(session({
  store: new SQLiteStore(path.join(__dirname, 'database.db'), {
    tableName: 'sessoes',
    wal: true
  }),
  secret: process.env.SESSION_SECRET || 'dev_secret_troque_em_producao',
  resave: false,
  saveUninitialized: false,   // não cria sessão antes do login
  rolling: true,              // renova maxAge a cada request
  cookie: {
    httpOnly: true,           // impede acesso via JS
    secure: process.env.NODE_ENV === 'production', // HTTPS em prod
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000    // 15 min (servidor); front cuida dos 5 min
  },
  name: 'ru.sid'              // nome do cookie (não expõe o padrão)
}));

// ============================================================
// 3) PASSPORT (OAuth Google — RF01)
// ============================================================
app.use(passport.initialize());
app.use(passport.session());

// ============================================================
// 4) ROTAS
// ============================================================
app.use('/auth', authRoutes);

// CRUDs (RF04)
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/cardapio', require('./routes/cardapio'));
app.use('/api/reservas', require('./routes/reservas'));
app.use('/api/avaliacoes', require('./routes/avaliacoes'));

// Dashboard (RF03) + Relatórios PDF (RF05)
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/relatorios', require('./routes/relatorios'));

// Health-check simples
app.get('/api/health', (req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// Rota raiz → redireciona para login
app.get('/', (req, res) => res.redirect('/index.html'));

// ============================================================
// 5) 404 + ERROR HANDLER
// ============================================================
app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

app.use((err, req, res, next) => {
  console.error('[ERRO]', err);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

// ============================================================
// 6) START
// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log(`   Login: http://localhost:${PORT}/index.html`);
});