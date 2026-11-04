const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Aponta para o arquivo database.db
const dbPath = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  // 1. Cria a tabela se ela ainda não existir
  db.run(`
CREATE TABLE IF NOT EXISTS musicas (
id INTEGER PRIMARY KEY AUTOINCREMENT,
titulo TEXT NOT NULL,
artista TEXT NOT NULL,
data_lancamento TEXT NOT NULL,
nota REAL NOT NULL
)
`);

  // 2. Limpa dados antigos de testes anteriores
  db.run('DELETE FROM musicas');

  // 3. Insere os dados iniciais
  const stmt = db.prepare(
    'INSERT INTO musicas (titulo, artista, data_lancamento, nota) VALUES (?, ?, ?, ?)'
  );

  stmt.run('Bohemian Rhapsody', 'Queen', '1975-10-31', 9.8);
  stmt.run('Like a Rolling Stone', 'Bob Dylan', '1965-07-20', 9.5);
  stmt.run('Smells Like Teen Spirit', 'Nirvana', '1991-09-10', 9.3);

  stmt.finalize(() => {
    console.log('Tabela criada e banco povoado com sucesso!');
  });
});