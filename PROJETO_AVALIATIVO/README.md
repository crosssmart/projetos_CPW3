# Sistema de Gestão do Refeitório Acadêmico (RU)

Sistema web completo para gestão do refeitório universitário, com autenticação via Google OAuth 2.0, controle de perfis (Aluno / Nutricionista / Admin), CRUDs de cardápio, reservas, usuários e avaliações, dashboard com gráficos em tempo real e exportação de relatórios em PDF.

---

## Sumário

- [Tecnologias](#-tecnologias)
- [Funcionalidades](#-funcionalidades)
- [Estrutura do Projeto](#-estrutura-do-projeto)
- [Pré-requisitos](#-pré-requisitos)
- [Instalação](#-instalação)
- [Configuração do Google OAuth](#-configuração-do-google-oauth)
- [Execução](#-execução)
- [Endpoints da API](#-endpoints-da-api)
- [Banco de Dados](#-banco-de-dados)
- [Requisitos Atendidos](#-requisitos-atendidos)
- [Autor](#-autor)

---

## Tecnologias

**Back-end:**

- Node.js 24
- Express 4
- SQLite3 (via `better-sqlite3`)
- Passport + `passport-google-oauth20` (OAuth 2.0)
- `express-session` + `express-sqlite` (sessão persistente)
- `pdfkit` (geração de PDF)

**Front-end:**

- HTML5 + CSS3 (responsivo, menu hambúrguer)
- JavaScript vanilla
- Chart.js (gráficos)
- FontAwesome (ícones)

---

## Funcionalidades

### RF01 — Autenticação & Sessão

- Login via Google OAuth 2.0 (qualquer conta Google)
- Três perfis: `aluno`, `nutricionista`, `admin`
- Sessão persistente em SQLite (`express-sqlite`)
- Cookies HTTP-Only, `SameSite=Lax`, `Secure` em produção

### RF02 — Auto-Logout por Inatividade

- Monitoramento de eventos DOM (`mousemove`, `keydown`, `click`, `scroll`, `touchstart`, `focus`)
- Encerramento automático da sessão após **5 minutos** sem uso
- Destruição do cookie + redirecionamento para login

### RF03 — Dashboard Interativo

- Cards: total de refeições servidas, reservas do dia, taxa de satisfação, alunos ativos
- Prato do dia
- Gráficos: consumo dos últimos 7 dias (linha), reservas por status (pizza), satisfação por tipo de refeição (barras)

### RF04 — CRUDs Completos

- **Cardápio:** criar, listar, filtrar (data/tipo), excluir — com tags alérgenas e dietéticas
- **Reservas:** criar, cancelar, marcar presença (admin/nutri), filtrar
- **Usuários:** listar, promover perfil, ativar/desativar, excluir (admin)
- **Avaliações:** criar (só reservas consumidas), listar, excluir

### RF05 — Geração de PDF

- **Consumo diário:** cabeçalho institucional + cards de resumo + tabela por refeição
- **Consumo mensal:** cabeçalho + cards + tabela por tipo + Top 5 pratos
- Filtros por data/período

---

## Pré-requisitos

- Node.js **20+** (recomendado 24)
- Conta Google (para criar credenciais OAuth)
- Git (opcional)

---

## Instalação

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/projeto-avaliativo.git
cd projeto-avaliativo/backend

# 2. Instale as dependências dentro da pasta /backend
npm install

# 3. Configure as variáveis de ambiente
cp .env.example .env
# Edite o .env com suas credenciais (veja próxima seção)

# 4. Crie o banco de dados
npm run init-db

# 5. Popule com dados de teste
npm run seed

# 6. Rodar em modo teste
npm run dev
```

---

### Autor

**Rogerio Rodrigues Benevides Filho**

- Curso: Tecnologia em Sistemas para Internet
- Disciplina: Construção de Páginas Web III
- Instituição: Instituto Federal de Mato Grosso do Sul (IFMS)
- Ano: 2026

<p data-importer="text" align="right">'-'</p>
