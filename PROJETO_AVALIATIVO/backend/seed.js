require('dotenv').config();
const db = require('./db');

// ---------- Utilidades ----------
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[rand(0, arr.length - 1)];

const NOMES = [
  'Ana Silva', 'Bruno Costa', 'Carla Souza', 'Daniel Lima', 'Eduarda Alves',
  'Felipe Rocha', 'Gabriela Dias', 'Henrique Melo', 'Isabela Nunes', 'João Pereira',
  'Karina Lopes', 'Lucas Martins', 'Mariana Reis', 'Nicolas Freitas', 'Olívia Campos',
  'Pedro Barbosa', 'Queren Farias', 'Rafael Gomes', 'Sofia Teixeira', 'Thiago Araújo'
];

const PRATOS = [
  'Frango grelhado com arroz', 'Feijoada completa', 'Macarrão à bolonhesa',
  'Peixe assado com legumes', 'Estrogonofe de frango', 'Lasanha de carne',
  'Strogonofe de carne', 'Arroz carreteiro', 'Bife acebolado', 'Panqueca de carne',
  'Galinhada', 'Escondidinho de mandioca', 'Risoto de legumes', 'Quibe assado',
  'Almôndega ao molho', 'Salada de grão-de-bico', 'Sopa de legumes', 'Omelete de forno'
];

const ACOMPANHAMENTOS = [
  'Arroz branco, feijão carioca, salada de alface e tomate',
  'Arroz integral, feijão preto, legumes no vapor',
  'Batata doce, salada de repolho, farofa',
  'Arroz, feijão, couve refogada',
  'Purê de batata, salada verde, vinagrete'
];

const TAGS_ALERGENAS = ['gluten', 'lactose', 'ovos', 'soja', 'amendoim', 'frutos_do_mar'];
const TAGS_DIETA = ['vegetariano', 'vegano', 'sem_gluten', 'sem_lactose', 'low_carb'];

// ---------- 1) Limpa tabelas na ordem correta (FK) ----------
db.exec(`
  DELETE FROM avaliacoes;
  DELETE FROM reservas;
  DELETE FROM cardapio;
  DELETE FROM usuarios;
`);

// ---------- 2) Insere usuários ----------
const insertUser = db.prepare(`
  INSERT INTO usuarios (google_id, nome, email, foto_url, perfil)
  VALUES (?, ?, ?, ?, ?)
`);

// Admin
const adminEmail = process.env.ADMIN_EMAIL || 'admin@exemplo.com';
insertUser.run('gid-admin', 'Administrador RU', adminEmail, null, 'admin');
console.log(`👤 Admin criado: ${adminEmail}`);

// Nutricionistas
insertUser.run('gid-nutri-1', 'Dra. Paula Ribeiro', 'paula.ribeiro@ru.edu.br', null, 'nutricionista');
insertUser.run('gid-nutri-2', 'Dr. Marcelo Antunes', 'marcelo.antunes@ru.edu.br', null, 'nutricionista');
console.log('👤 2 Nutricionistas criados');

// 100 Alunos
const nomesUsados = new Set();
let contador = 1;
for (let i = 0; i < 100; i++) {
  let nome;
  do {
    nome = `${pick(NOMES)} ${contador++}`;
  } while (nomesUsados.has(nome));
  nomesUsados.add(nome);

  const email = `aluno${i + 1}@aluno.edu.br`;
  insertUser.run(`gid-aluno-${i + 1}`, nome, email, null, 'aluno');
}
console.log('👤 100 Alunos criados');

// ---------- 3) Insere cardápio (10 dias × almoço + janta) ----------
const insertCardapio = db.prepare(`
  INSERT INTO cardapio (data, tipo, prato_principal, acompanhamentos, tags_alergenas, tags_dieta)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const hoje = new Date();
const refeicoesCriadas = [];

for (let d = 0; d < 10; d++) {
  const data = new Date(hoje);
  data.setDate(hoje.getDate() + d);
  const iso = data.toISOString().slice(0, 10);

  for (const tipo of ['almoco', 'janta']) {
    const prato = pick(PRATOS);
    const acomp = pick(ACOMPANHAMENTOS);
    const alergenos = JSON.stringify(
      Array.from({ length: rand(0, 2) }, () => pick(TAGS_ALERGENAS))
        .filter((v, i, a) => a.indexOf(v) === i)
    );
    const dieta = JSON.stringify(
      Array.from({ length: rand(0, 2) }, () => pick(TAGS_DIETA))
        .filter((v, i, a) => a.indexOf(v) === i)
    );

    const info = insertCardapio.run(iso, tipo, prato, acomp, alergenos, dieta);
    refeicoesCriadas.push(info.lastInsertRowid);
  }
}
console.log(`🍽️  ${refeicoesCriadas.length} refeições criadas`);

// ---------- 4) Insere reservas (~150) ----------
const alunos = db.prepare(`SELECT id FROM usuarios WHERE perfil = 'aluno'`).all();

const insertReserva = db.prepare(`
  INSERT OR IGNORE INTO reservas (usuario_id, cardapio_id, status)
  VALUES (?, ?, ?)
`);

let totalReservas = 0;
const statusPossiveis = ['confirmada', 'confirmada', 'confirmada', 'consumida', 'cancelada'];

// Cada aluno reserva entre 1 e 3 refeições aleatórias
for (const aluno of alunos) {
  const qtd = rand(1, 3);
  const refeicoesEscolhidas = new Set();

  for (let i = 0; i < qtd; i++) {
    const cardapioId = pick(refeicoesCriadas);
    if (refeicoesEscolhidas.has(cardapioId)) continue;
    refeicoesEscolhidas.add(cardapioId);

    const status = pick(statusPossiveis);
    const info = insertReserva.run(aluno.id, cardapioId, status);
    if (info.changes > 0) totalReservas++;
  }
}
console.log(`📅 ${totalReservas} reservas criadas`);

// ---------- 5) Insere avaliações (~60) ----------
// Só reservas com status 'consumida' podem ser avaliadas
const reservasConsumidas = db.prepare(`
  SELECT id FROM reservas WHERE status = 'consumida' ORDER BY RANDOM() LIMIT 60
`).all();

const insertAvaliacao = db.prepare(`
  INSERT INTO avaliacoes (reserva_id, nota, comentario)
  VALUES (?, ?, ?)
`);

const COMENTARIOS = [
  'Comida muito boa, bem temperada.',
  'Achei um pouco salgado.',
  'Ótima opção vegetariana!',
  'Poderia ter mais variedade.',
  'Sempre fresco e bem servido.',
  'A sobremesa estava excelente.',
  null, null, null, null  // parte sem comentário
];

let totalAvaliacoes = 0;
for (const r of reservasConsumidas) {
  const nota = rand(3, 5); // distribuição realista (3–5)
  const comentario = pick(COMENTARIOS);
  insertAvaliacao.run(r.id, nota, comentario);
  totalAvaliacoes++;
}
console.log(`⭐ ${totalAvaliacoes} avaliações criadas`);

// ---------- Resumo final ----------
console.log('\n================ RESUMO DO SEED ================');
console.log(`Usuários:    ${db.prepare('SELECT COUNT(*) AS c FROM usuarios').get().c}`);
console.log(`  - Admin:   ${db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE perfil='admin'").get().c}`);
console.log(`  - Nutri:   ${db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE perfil='nutricionista'").get().c}`);
console.log(`  - Aluno:   ${db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE perfil='aluno'").get().c}`);
console.log(`Cardápio:    ${db.prepare('SELECT COUNT(*) AS c FROM cardapio').get().c}`);
console.log(`Reservas:    ${db.prepare('SELECT COUNT(*) AS c FROM reservas').get().c}`);
console.log(`Avaliações:  ${db.prepare('SELECT COUNT(*) AS c FROM avaliacoes').get().c}`);
console.log('================================================\n');

db.close();
console.log('✅ Seed concluído com sucesso!');