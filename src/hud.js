const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** DOM overlay: score HUD, start / game-over screens, leaderboard and floating score popups. */
export class Hud {
  constructor({ onStart, onRestart, onToggleSound, onSaveScore }) {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      score: $('score'),
      best: $('best'),
      start: $('overlay-start'),
      gameover: $('overlay-gameover'),
      finalScore: $('final-score'),
      saveForm: $('save-form'),
      nameInput: $('name-input'),
      hint: $('gameover-hint'),
      scoresStart: $('scores-start'),
      scoresGameover: $('scores-gameover'),
      btnSound: $('btn-sound'),
      iconSoundOn: $('icon-sound-on'),
      iconSoundOff: $('icon-sound-off'),
      btnRestart: $('btn-restart'),
      btnPlay: $('btn-play'),
      btnAgain: $('btn-again'),
      popups: $('popups'),
    };

    this.el.btnPlay.addEventListener('click', onStart);
    this.el.btnAgain.addEventListener('click', onStart);
    this.el.btnRestart.addEventListener('click', onRestart);
    this.el.btnSound.addEventListener('click', () => onToggleSound());
    this.el.saveForm.addEventListener('submit', (e) => {
      e.preventDefault();
      onSaveScore(this.el.nameInput.value);
    });
    this.lastScore = 0;
  }

  showMenu(scores) {
    this.el.start.classList.remove('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.renderScores(this.el.scoresStart, scores);
  }

  startRun(best) {
    this.el.start.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.setScore(0, best, { animate: false });
  }

  setScore(score, best, { animate = true } = {}) {
    const el = this.el.score;
    el.textContent = score;
    this.el.best.textContent = Math.max(best ?? 0, score);
    if (animate && score !== this.lastScore) {
      el.classList.remove('bump');
      void el.offsetWidth; // restart the CSS animation
      el.classList.add('bump');
    }
    this.lastScore = score;
  }

  setBest(best) {
    this.el.best.textContent = Math.max(best ?? 0, this.lastScore);
  }

  setSound(muted) {
    this.el.iconSoundOn.classList.toggle('hidden', muted);
    this.el.iconSoundOff.classList.toggle('hidden', !muted);
  }

  showGameOver({ score, defaultName, scores, canSave }) {
    this.el.finalScore.textContent = score;
    this.el.nameInput.value = defaultName;
    this.el.saveForm.classList.toggle('hidden', !canSave);
    this.el.hint.classList.toggle('hidden', canSave);
    this.renderScores(this.el.scoresGameover, scores);
    this.el.gameover.classList.remove('hidden');
    if (canSave) setTimeout(() => this.el.nameInput.select(), 50);
  }

  showSavedScores(scores, highlightIndex) {
    this.el.saveForm.classList.add('hidden');
    this.el.hint.classList.remove('hidden');
    this.el.hint.textContent = highlightIndex >= 0 ? `You're #${highlightIndex + 1} on the leaderboard!` : 'Saved.';
    this.renderScores(this.el.scoresGameover, scores, highlightIndex);
    this.el.btnAgain.focus();
  }

  renderScores(list, scores, highlightIndex = -1) {
    if (!scores.length) {
      list.innerHTML = '<li class="score-empty">No scores yet – be the first!</li>';
      return;
    }
    list.innerHTML = scores
      .map(
        (s, i) =>
          `<li class="score-row${i === highlightIndex ? ' highlight' : ''}"><span class="rank">${i + 1}</span><span class="name">${escapeHtml(s.name)}</span><span class="pts">${s.score}</span></li>`,
      )
      .join('');
  }

  /** Floating "+N" text at screen coordinates. */
  popup(text, x, y, kind = 'block') {
    const el = document.createElement('div');
    el.className = `popup popup-${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    this.el.popups.appendChild(el);
  }
}
