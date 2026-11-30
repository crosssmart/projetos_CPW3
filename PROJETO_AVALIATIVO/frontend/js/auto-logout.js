/* ============================================================
   RF02 — AUTO-LOGOUT POR INATIVIDADE (5 MINUTOS)
   Monitora eventos DOM e encerra a sessão após 5 min sem uso.
   ============================================================ */
(function () {
  const TEMPO_LIMITE = 5 * 60 * 1000; // 5 minutos
  let timer = null;
  let ultimoReset = Date.now();

  // Cria o toast (aviso de inatividade)
  const toast = document.createElement('div');
  toast.className = 'toast aviso';
  document.body.appendChild(toast);

  function mostrarToast(msg, tipo = 'aviso', duracao = 4000) {
    toast.textContent = msg;
    toast.className = 'toast show ' + tipo;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toast.className = 'toast'; }, duracao);
  }

  function logout(forcado = false) {
    mostrarToast('Sessão encerrada por inatividade. Redirecionando...', 'erro');
    setTimeout(() => {
      fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' })
        .catch(() => { })
        .finally(() => { window.location.href = '/index.html'; });
    }, 1500);
  }

  function resetTimer() {
    ultimoReset = Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => logout(true), TEMPO_LIMITE);
  }

  // Eventos que contam como "atividade"
  const eventos = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart', 'focus'];
  eventos.forEach(evt => {
    document.addEventListener(evt, resetTimer, { passive: true });
  });

  // Também reseta ao trocar de aba
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resetTimer();
  });

  // Inicia o timer
  resetTimer();

  // Expõe reset manual (útil para chamadas fetch)
  window.__resetInatividade = resetTimer;
})();