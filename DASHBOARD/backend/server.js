const express = require('express');
const session = require('express-session');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const path = require('path');
const app = express();
require('dotenv').config();

// Permite que o Node leia os dados enviados pelo formulário HTML
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Servir a pasta frontend inteira
app.use(express.static(path.join(__dirname, '../frontend')));

// Importa o SQLite nativo
const sqlite3 = require('sqlite3').verbose();

// --- CONFIGURAÇÃO DO BANCO DE DADOS (SQLite) ---
const dbPath = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath);

// Garante que a tabela existe no arranque da aplicação
db.serialize(() => {
  db.run(`
CREATE TABLE IF NOT EXISTS musicas (
id INTEGER PRIMARY KEY AUTOINCREMENT,
titulo TEXT NOT NULL,
artista TEXT NOT NULL,
data_lancamento TEXT NOT NULL,
nota REAL NOT NULL
)
`);
});

// Configuração da Sessão (Expira em 15 minutos)
app.use(session({
  secret: 'minha_chave_secreta',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 15 * 60 * 1000 } // 15 minutos
}));

const EMAIL_REMETENTE = process.env.EMAIL_REMETENTE;
const EMAIL_SENHA_APP = process.env.EMAIL_SENHA_APP; // Palavra-passe de aplicação (16 chars)

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: EMAIL_REMETENTE,
    pass: EMAIL_SENHA_APP
  }
});

// Função auxiliar: gera um código numérico de 4 dígitos
function gerarCodigo() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

// Middleware de proteção
function verificaAcesso(req, res, next) {
  if (req.session.user && req.session.verificado) {
    next();
  } else {
    res.redirect('/login');
  }
}

// ------------ ROTAS ---------------
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.post('/login', async (req, res) => {
  const { email } = req.body;

  if (!email || !email.includes('@')) {
    return res.send('Email inválido. <a href="/login">Voltar</a>');
  }

  const codigo = gerarCodigo();

  req.session.codigo = codigo;
  req.session.email = email;
  req.session.verificado = false;

  try {
    await transporter.sendMail({
      from: `"Sistema de Login" <${EMAIL_REMETENTE}>`,
      to: email,
      subject: 'O teu código de verificação',
      html: `
        <h2>Autenticação em dois passos</h2>
        <p>O código de verificação é:</p>
        <h1 style="color:#2c3e50; letter-spacing:8px;">${codigo}</h1>
        <p>Este código expira em 15 minutos.</p>
      `
    });

    res.redirect('/confirmar');
  } catch (err) {
    console.error('Erro ao enviar email:', err);
    res.status(500).send('Erro ao enviar o email. Verificar a configuração. <a href="/login">Voltar</a>');
  }
});

app.get('/confirmar', (req, res) => {
  if (!req.session.codigo) return res.redirect('/login');
  res.sendFile(path.join(__dirname, '../frontend/confirmar.html'));
});

app.post('/confirmar', (req, res) => {
  const { codigo } = req.body;

  if (req.session.codigo && codigo === req.session.codigo) {
    req.session.verificado = true;
    req.session.user = req.session.email;
    delete req.session.codigo;

    return res.redirect('/dashboard');
  }

  req.session.destroy(() => {
    return res.redirect('/login');
  });
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dashboard.html'));
});

// ----------- ROTAS DO BD ------------

// LISTAR (com suporte a pesquisa via ?q=)
app.get('/api/musicas', verificaAcesso, (req, res) => {
  const q = (req.query.q || '').trim();
  let sql = 'SELECT * FROM musicas';
  const params = [];

  if (q) {
    sql += ' WHERE titulo LIKE ? OR artista LIKE ? OR CAST(id AS TEXT) LIKE ?';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  sql += ' ORDER BY id ASC';

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Erro ao consultar o banco de dados' });
    }
    res.json(rows);
  });
});

// ROTA PDF

app.get('/api/musicas/pdf', verificaAcesso, (req, res) => {
  db.all('SELECT * FROM musicas', [], (err, musicas) => {
    const doc = new PDFDocument();

    //Faz o navegador baixar o arquivo
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=produtos.pdf');
    doc.pipe(res);

    // Escreve os dados no PDF
    doc.fontSize(16).text('Lista de Musicas', { align: 'center' });
    doc.moveDown();

    musicas.forEach(m => {
      doc.fontSize(12).text(`${m.id} - ${m.titulo} - ${m.artista} - Lançamento: ${m.data_lancamento} - Nota:${m.nota}`);
    });

    doc.end(); //Finaliza e envia
  })
})




// CRIAR (responde JSON para ser usado via fetch)
app.post('/api/musicas/novo', verificaAcesso, (req, res) => {
  const { titulo, artista, data_lancamento, nota } = req.body;

  if (!titulo || !artista || !data_lancamento || nota === undefined || nota === '') {
    return res.status(400).json({ error: 'Preencha todos os campos.' });
  }

  const notaNum = Number(nota);
  if (isNaN(notaNum) || notaNum < 0 || notaNum > 10) {
    return res.status(400).json({ error: 'A nota deve ser um número entre 0 e 10.' });
  }

  const sql = 'INSERT INTO musicas (titulo, artista, data_lancamento, nota) VALUES (?, ?, ?, ?)';

  db.run(sql, [titulo, artista, data_lancamento, notaNum], function (err) {
    if (err) {
      return res.status(500).json({ error: 'Erro ao cadastrar música' });
    }
    res.status(201).json({
      id: this.lastID,
      titulo,
      artista,
      data_lancamento,
      nota: notaNum
    });
  });
});

// DELETAR (via fetch)
app.delete('/api/musicas/deletar/:id', verificaAcesso, (req, res) => {
  const id = req.params.id;
  const sql = 'DELETE FROM musicas WHERE id = ?';

  db.run(sql, [id], function (err) {
    if (err) {
      return res.status(500).json({ error: 'Erro ao excluir música' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Música não encontrada.' });
    }
    res.json({ ok: true, id });
  });
});

// Rota GET antiga mantida para compatibilidade (redireciona)
app.get('/api/musicas/deletar/:id', verificaAcesso, (req, res) => {
  const id = req.params.id;
  db.run('DELETE FROM musicas WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).send('Erro ao excluir música');
    res.redirect('/dashboard');
  });
});

// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

// Inicia o servidor
app.listen(3000, () => {
  console.log('Servidor a correr! Aceda a: http://localhost:3000/login');
});