const express = require('express');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const db = require('../db');

const router = express.Router();

// ============================================================
// 1) CONFIGURAÇÃO DA ESTRATÉGIA GOOGLE
// ============================================================
passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback'
},
  (accessToken, refreshToken, profile, done) => {
    try {
      const googleId = profile.id;
      const email = profile.emails?.[0]?.value;
      const nome = profile.displayName;
      const foto = profile.photos?.[0]?.value || null;

      if (!email) {
        return done(new Error('E-mail não retornado pelo Google'), null);
      }

      // Procura usuário existente
      let usuario = db.prepare('SELECT * FROM usuarios WHERE google_id = ?').get(googleId);

      if (!usuario) {
        // Cria novo usuário como 'aluno'
        const info = db.prepare(`
          INSERT INTO usuarios (google_id, nome, email, foto_url, perfil)
          VALUES (?, ?, ?, ?, 'aluno')
        `).run(googleId, nome, email, foto);

        usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(info.lastInsertRowid);
        console.log(`Novo usuário criado: ${email}`);
      } else {
        // Atualiza nome/foto se mudaram
        db.prepare(`
          UPDATE usuarios SET nome = ?, foto_url = ? WHERE id = ?
        `).run(nome, foto, usuario.id);
        usuario.nome = nome;
        usuario.foto_url = foto;
      }

      // Bloqueia usuários inativos
      if (!usuario.ativo) {
        return done(null, false, { message: 'Usuário desativado' });
      }

      return done(null, usuario);
    } catch (err) {
      return done(err, null);
    }
  }
));

// Serialização: guarda apenas o ID na sessão
passport.serializeUser((usuario, done) => done(null, usuario.id));

// Desserialização: busca do banco a cada request
passport.deserializeUser((id, done) => {
  try {
    const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
    done(null, usuario || false);
  } catch (err) {
    done(err, null);
  }
});

// ============================================================
// 2) MIDDLEWARES DE CONTROLE
// ============================================================

// Garante que o usuário está autenticado
function estaAutenticado(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) return next();
  return res.status(401).json({ error: 'Não autenticado' });
}

// Restringe perfis
function autorizaPerfil(...perfis) {
  return (req, res, next) => {
    if (!req.isAuthenticated || !req.isAuthenticated()) {
      return res.status(401).json({ error: 'Não autenticado' });
    }
    if (!perfis.includes(req.user.perfil)) {
      return res.status(403).json({ error: 'Acesso negado para este perfil' });
    }
    next();
  };
}

// ============================================================
// 3) ROTAS
// ============================================================

// Inicia o fluxo OAuth
router.get('/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account'
  })
);

// Callback do Google
router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/index.html?erro=login' }),
  (req, res) => {
    // Redireciona para dashboard após login bem-sucedido
    res.redirect('/dashboard.html');
  }
);

// Retorna o usuário logado (usado pelo front)
router.get('/me', (req, res) => {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({ autenticado: false });
  }
  const { id, nome, email, foto_url, perfil } = req.user;
  res.json({
    autenticado: true,
    usuario: { id, nome, email, foto_url, perfil }
  });
});

// Logout (RF02) — destrói sessão e limpa cookie
router.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy((err2) => {
      if (err2) return next(err2);
      res.clearCookie('ru.sid', { path: '/' });
      return res.json({ ok: true });
    });
  });
});

// Logout via GET (fallback para links/redirecionamentos)
router.get('/logout', (req, res) => {
  req.logout(() => {
    req.session.destroy(() => {
      res.clearCookie('ru.sid', { path: '/' });
      res.redirect('/index.html');
    });
  });
});

// Apenas para testes anteriores
// if (process.env.NODE_ENV !== 'production') {
//   router.post('/dev-login', (req, res, next) => {
//     const { email } = req.body;
//     if (!email) return res.status(400).json({ error: 'email obrigatório' });

//     const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
//     if (!usuario) return res.status(404).json({ error: 'Usuário não encontrado no seed' });

//     req.login(usuario, (err) => {
//       if (err) return next(err);
//       res.json({ ok: true, usuario: { id: usuario.id, nome: usuario.nome, perfil: usuario.perfil } });
//     });
//   });
// }

module.exports = router;
module.exports.estaAutenticado = estaAutenticado;
module.exports.autorizaPerfil = autorizaPerfil;