const CHEER_SECONDS = 5;
const CHEER_INTERVAL_MS = 110;
const CHEER_EMOJIS = ['🔥', '💪', '🏆', '🌟', '💯', '🎉', '👏', '✨', '🚀', '😎', '🥳', '⭐', '👍', '🌈', '💥', '🎯', '🌊', '🥇', '💫', '🙌'];
const CHEER_PHRASES = [
  'Awesome!',
  'Great job!',
  "You're on fire!",
  'Incredible!',
  'Keep it up!',
  'Amazing!',
  'Fantastic!',
  'Unstoppable!',
  "You're a superstar!",
  'What a splash!',
  'Wow!',
  'Sensational!',
];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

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
      cheer: $('cheer'),
      cheerPhrase: $('cheer-phrase'),
    };
    this.cheerUntil = 0;
    this.cheerTimer = null;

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
    this.stopCheer();
    this.el.start.classList.remove('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.renderScores(this.el.scoresStart, scores);
  }

  startRun(best) {
    this.stopCheer();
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

  /**
   * Celebrates a cleared line: motivational emojis float up the screen for five
   * seconds behind a motivational banner. Another call restarts the five seconds.
   */
  cheer(seconds = CHEER_SECONDS) {
    this.cheerUntil = performance.now() + seconds * 1000;
    const phrase = this.el.cheerPhrase;
    phrase.textContent = pick(CHEER_PHRASES);
    phrase.classList.remove('hidden', 'pop');
    void phrase.offsetWidth; // restart the pop animation
    phrase.classList.add('pop');
    if (!this.cheerTimer) {
      this.cheerTimer = setInterval(() => this.tickCheer(), CHEER_INTERVAL_MS);
      this.spawnEmoji();
    }
  }

  tickCheer() {
    if (performance.now() >= this.cheerUntil) this.stopCheer();
    else this.spawnEmoji();
  }

  spawnEmoji() {
    const el = document.createElement('span');
    el.className = 'cheer-emoji';
    el.textContent = pick(CHEER_EMOJIS);
    el.style.left = `${Math.random() * 100}%`;
    el.style.fontSize = `${28 + Math.random() * 36}px`;
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 160}px`);
    el.style.setProperty('--tilt', `${(Math.random() - 0.5) * 50}deg`);
    el.style.animationDuration = `${1.8 + Math.random()}s`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    this.el.cheer.appendChild(el);
  }

  stopCheer() {
    clearInterval(this.cheerTimer);
    this.cheerTimer = null;
    this.el.cheer.replaceChildren();
    this.el.cheerPhrase.classList.add('hidden');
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
