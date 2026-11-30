-- ============================================================
-- SISTEMA DE GESTÃO DO REFEITÓRIO ACADÊMICO (RU)
-- Schema SQLite3 simplificado — atende RF01–RF05
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1) USUARIOS
--    Perfis: 'aluno' | 'nutricionista' | 'admin'
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    google_id   TEXT    NOT NULL UNIQUE,
    nome        TEXT    NOT NULL,
    email       TEXT    NOT NULL UNIQUE,
    foto_url    TEXT,
    perfil      TEXT    NOT NULL DEFAULT 'aluno'
                CHECK (perfil IN ('aluno', 'nutricionista', 'admin')),
    ativo       INTEGER NOT NULL DEFAULT 1
                CHECK (ativo IN (0, 1)),
    criado_em   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------------------------
-- 2) CARDAPIO
--    Uma refeição por (data, tipo). Tipo: 'almoco' | 'janta'
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cardapio (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    data            TEXT    NOT NULL,               -- YYYY-MM-DD
    tipo            TEXT    NOT NULL
                    CHECK (tipo IN ('almoco', 'janta')),
    prato_principal TEXT    NOT NULL,
    acompanhamentos TEXT,
    tags_alergenas  TEXT    NOT NULL DEFAULT '[]', -- JSON array
    tags_dieta      TEXT    NOT NULL DEFAULT '[]', -- JSON array
    criado_em       TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (data, tipo)
);

-- ------------------------------------------------------------
-- 3) RESERVAS
--    Status: 'confirmada' | 'cancelada' | 'consumida'
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id  INTEGER NOT NULL,
    cardapio_id INTEGER NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'confirmada'
                CHECK (status IN ('confirmada', 'cancelada', 'consumida')),
    criado_em   TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (usuario_id)  REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (cardapio_id) REFERENCES cardapio(id) ON DELETE CASCADE,
    UNIQUE (usuario_id, cardapio_id)  -- impede reserva duplicada
);

-- ------------------------------------------------------------
-- 4) AVALIACOES
--    Nota 1..5 + comentário. 1 avaliação por reserva.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS avaliacoes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    reserva_id  INTEGER NOT NULL UNIQUE,
    nota        INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario  TEXT,
    criado_em   TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (reserva_id) REFERENCES reservas(id) ON DELETE CASCADE
);
