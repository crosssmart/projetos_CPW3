/* ============================================================
   HELPERS COMPARTILHADOS
   ============================================================ */

// Fetch com tratamento de erro + reset do timer de inatividade
async function api(url, options = {}) {
  if (window.__resetInatividade) window.__resetInatividade();

  const resp = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });

  if (resp.status === 401) {
    window.location.href = '/index.html';
    throw new Error('Não autenticado');
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || 'Erro na requisição');
  return data;
}

// Mostra mensagem no elemento com id="mensagem"
function mostrarMensagem(texto, tipo = 'sucesso') {
  const el = document.getElementById('mensagem');
  if (!el) return alert(texto);
  el.textContent = texto;
  el.className = 'mensagem ' + tipo;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = 'mensagem'; }, 4000);
}

// Formata data ISO → DD/MM/YYYY
function formatarData(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

// Escapa HTML para evitar XSS
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Inicializa menu hambúrguer + carrega dados do usuário no header
function initLayout(paginaAtiva = '') {
  // Menu hambúrguer
  const btn = document.querySelector('.hamburger');
  const nav = document.querySelector('.nav');
  if (btn && nav) {
    btn.addEventListener('click', () => nav.classList.toggle('aberto'));
  }

  // Marca link ativo
  document.querySelectorAll('.nav a').forEach(a => {
    if (a.getAttribute('href') === paginaAtiva) a.classList.add('ativo');
  });

  // Carrega usuário no header
  api('/auth/me').then(({ usuario }) => {
    const el = document.getElementById('usuario-header');
    if (!el) return;
    el.innerHTML = `
      ${usuario.foto_url ? `<img src="${esc(usuario.foto_url)}" alt="">` : ''}
      <span>${esc(usuario.nome.split(' ')[0])} · ${esc(usuario.perfil)}</span>
      <a href="#" id="btn-logout" class="btn pequeno vermelho" style="margin-left:8px">Sair</a>
    `;
    document.getElementById('btn-logout').addEventListener('click', (e) => {
      e.preventDefault();
      fetch('/auth/logout', { method: 'POST' })
        .finally(() => { window.location.href = '/index.html'; });
    });

    // Esconde itens de menu conforme perfil
    if (usuario.perfil === 'aluno') {
      document.querySelectorAll('[data-perfil-admin]').forEach(el => el.remove());
    }
  }).catch(() => { });
}