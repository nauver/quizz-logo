/* Europe Day 2026 – CoR Quiz (EN / FR / NL) */

const CONFIG = {
  questionsPerGame: 5,
  optionsCount: 4,
  timerSeconds: 30,
  revealDelayMs: 2400,
  antiRepeatGames: 3
};

let state = {
  lang: loadLang(),
  data: null,
  gameQuestions: [],
  index: 0,
  score: 0,
  locked: false,
  timer: null,
  answersLog: [] // {id, chosen, isCorrect}
};

const UI = {
  en: {
    subtitle: 'Interactive quiz',
    welcomeTitle: 'Welcome!',
    welcomeText: 'Test your knowledge about Europe’s cities and regions.',
    start: 'Start',
    qCounter: (i,n)=>`Question ${i} of ${n}`,
    time: 'Time',
    timesUp: "Time’s up!",
    finalTitle: 'Well done!',
    finalScore: (s,n)=>`Your score: ${s} / ${n}`,
    thanks: 'Thank you for taking part.',
    replay: 'Play again',
    learnMoreTitle: 'Learn more – correct answers',
    yourAnswer: 'Your answer',
    correctAnswer: 'Correct answer'
  },
  fr: {
    subtitle: 'Quiz interactif',
    welcomeTitle: 'Bienvenue !',
    welcomeText: 'Teste tes connaissances sur les villes et les régions d’Europe.',
    start: 'Démarrer',
    qCounter: (i,n)=>`Question ${i} sur ${n}`,
    time: 'Temps',
    timesUp: "Temps écoulé !",
    finalTitle: 'Bravo !',
    finalScore: (s,n)=>`Ton score : ${s} / ${n}`,
    thanks: 'Merci d’avoir participé.',
    replay: 'Rejouer',
    learnMoreTitle: 'Pour aller plus loin – bonnes réponses',
    yourAnswer: 'Ta réponse',
    correctAnswer: 'Bonne réponse'
  },
  nl: {
    subtitle: 'Interactieve quiz',
    welcomeTitle: 'Welkom!',
    welcomeText: 'Test je kennis over Europese steden en regio’s.',
    start: 'Start',
    qCounter: (i,n)=>`Vraag ${i} van ${n}`,
    time: 'Tijd',
    timesUp: 'Tijd is om!',
    finalTitle: 'Goed gedaan!',
    finalScore: (s,n)=>`Je score: ${s} / ${n}`,
    thanks: 'Bedankt voor je deelname.',
    replay: 'Opnieuw spelen',
    learnMoreTitle: 'Meer weten – juiste antwoorden',
    yourAnswer: 'Jouw antwoord',
    correctAnswer: 'Juiste antwoord'
  }
};

init();

function init(){
  setActiveLangButton();
  document.getElementById('subtitle').textContent = UI[state.lang].subtitle;

  document.querySelectorAll('[data-lang]').forEach(btn=>{
    btn.addEventListener('click', () => {
      const l = btn.dataset.lang;
      state.lang = l;
      saveLang(l);
      setActiveLangButton();
      document.getElementById('subtitle').textContent = UI[state.lang].subtitle;
      // Re-render current screen
      if(!state.data){ return; }
      if(state.index === -1) { showWelcome(); return; }
      if(state.index >= state.gameQuestions.length) { showFinal(); return; }
      render();
    });
  });

  fetch('questions.json')
    .then(r=>r.json())
    .then(data=>{
      state.data = data;
      showWelcome();
    });
}

function showWelcome(){
  clearTimer();
  state.locked = true;
  state.index = -1;
  const t = UI[state.lang];
  const el = document.getElementById('stage');
  el.innerHTML = `
    <section class="card center">
      <h1 class="big">${escapeHtml(t.welcomeTitle)}</h1>
      <p class="lead">${escapeHtml(t.welcomeText)}</p>
      <button class="primary" id="startBtn">${escapeHtml(t.start)}</button>
      <p class="small">CoR – European Committee of the Regions</p>
    </section>
  `;
  document.getElementById('startBtn').onclick = startGame;
}

function startGame(){
  state.score = 0;
  state.index = 0;
  state.locked = false;
  state.answersLog = [];
  state.gameQuestions = pickQuestions();
  render();
}

function pickQuestions(){
  const all = state.data.items || [];
  const recentKey = 'corQuizRecentIds';
  const recent = loadRecent(recentKey);
  const avoidCount = CONFIG.questionsPerGame * CONFIG.antiRepeatGames;

  let candidates = all.filter(q=>!recent.includes(q.id));
  if(candidates.length < CONFIG.questionsPerGame){
    candidates = all.slice();
  }

  const chosen = [];
  const usedIds = new Set();
  while(chosen.length < CONFIG.questionsPerGame && candidates.length){
    const idx = Math.floor(Math.random()*candidates.length);
    const q = candidates.splice(idx,1)[0];
    if(!usedIds.has(q.id)){
      chosen.push(q);
      usedIds.add(q.id);
    }
  }

  const newRecent = [...recent, ...chosen.map(q=>q.id)].slice(-avoidCount);
  localStorage.setItem(recentKey, JSON.stringify(newRecent));
  return chosen;
}

function render(){
  if(!state.data){ return; }
  if(state.index >= state.gameQuestions.length){
    showFinal();
    return;
  }
  showQuestion(state.gameQuestions[state.index]);
}

function showQuestion(q){
  clearTimer();
  state.locked = false;
  state.timeLeft = CONFIG.timerSeconds;
  const t = UI[state.lang];
  const stage = document.getElementById('stage');
  const opts = buildOptions(q);
  const prompt = (q.prompt && (q.prompt[state.lang] || q.prompt.en)) || '';

  stage.innerHTML = `
    <section class="card">
      <div class="toprow">
        <div class="pill">${escapeHtml(t.qCounter(state.index+1, state.gameQuestions.length))}</div>
        <div class="timer" aria-label="${escapeHtml(t.time)}">
          <div class="bar"><span id="barFill"></span></div>
          <div class="timeleft" id="timeLeft">${CONFIG.timerSeconds}s</div>
        </div>
      </div>
      <h2 class="question">${escapeHtml(prompt)}</h2>
      <div class="answers" id="answers" role="list"></div>
      <div class="footerrow">
        <div class="pill">Score: ${state.score}</div>
      </div>
    </section>
  `;

  const answersEl = document.getElementById('answers');
  opts.forEach(val=>{
    const b = document.createElement('button');
    b.className = 'answer-btn';
    b.type = 'button';
    b.textContent = val;
    b.addEventListener('click', ()=> onAnswer(q, val));
    answersEl.appendChild(b);
  });

  startTimer(q);
}

function buildOptions(q){
  const type = q.type;
  const poolRaw = (state.data.pools && state.data.pools[type]) ? state.data.pools[type] : [];
  const pool = poolRaw.filter(x=>!looksLikeSite(x));
  const correct = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];

  const options = new Set();
  correct.forEach(c=>options.add(c));

  // Add distractors
  const shuffled = shuffle(pool.filter(x=>!correct.includes(x)));
  for(let i=0; options.size < CONFIG.optionsCount && i < shuffled.length; i++){
    options.add(shuffled[i]);
  }

  // If still not enough (e.g., tiny pool), pad with generic placeholders removed later
  const out = shuffle([...options]);
  return out.slice(0, CONFIG.optionsCount);
}

function onAnswer(q, chosen){
  if(state.locked) return;
  state.locked = true;

  const correct = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
  const isCorrect = correct.includes(chosen);
  if(isCorrect) state.score += 1;

  state.answersLog.push({ id: q.id, chosen, isCorrect });

  revealAnswers(q, chosen);
  setTimeout(()=>{
    state.index += 1;
    render();
  }, CONFIG.revealDelayMs);
}

function revealAnswers(q, chosen){
  const correct = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
  document.querySelectorAll('.answer-btn').forEach(btn=>{
    const val = btn.textContent;
    if(correct.includes(val)){
      btn.classList.add('correct','reveal');
    }
    if(val === chosen && !correct.includes(val)){
      btn.classList.add('wrong');
    }
    btn.disabled = true;
  });
}

function startTimer(q){
  const bar = document.getElementById('barFill');
  const tl = document.getElementById('timeLeft');
  const total = CONFIG.timerSeconds;
  const start = Date.now();
  state.timer = setInterval(()=>{
    const elapsed = (Date.now()-start)/1000;
    const left = Math.max(0, Math.ceil(total - elapsed));
    if(tl) tl.textContent = `${left}s`;
    const pct = Math.max(0, (total - elapsed) / total);
    if(bar) bar.style.width = `${pct*100}%`;
    if(elapsed >= total){
      clearTimer();
      if(!state.locked){
        state.locked = true;
        // log timeout as incorrect with empty answer
        state.answersLog.push({ id: q.id, chosen: '__timeout__', isCorrect: false });
        revealAnswers(q, '__timeout__');
        setTimeout(()=>{
          state.index += 1;
          render();
        }, CONFIG.revealDelayMs);
      }
    }
  }, 100);
}

function showFinal(){
  clearTimer();
  const t = UI[state.lang];
  const stage = document.getElementById('stage');
  const n = state.gameQuestions.length;

  const reviewHtml = buildReviewHtml();

  stage.innerHTML = `
    <section class="card">
      <div class="center">
        <h1 class="big">${escapeHtml(t.finalTitle)}</h1>
        <p class="lead">${escapeHtml(t.finalScore(state.score, n))}</p>
        <p class="lead">${escapeHtml(t.thanks)}</p>
      </div>

      <div class="review">
        <h3 class="review-title">${escapeHtml(t.learnMoreTitle)}</h3>
        ${reviewHtml}
      </div>

      <div class="footerrow">
        <button class="primary outline" id="replayBtn">${escapeHtml(t.replay)}</button>
        <span class="small">CoR – European Committee of the Regions</span>
      </div>
    </section>
  `;
  document.getElementById('replayBtn').onclick = startGame;
}

function buildReviewHtml(){
  const t = UI[state.lang];
  const byId = new Map((state.gameQuestions||[]).map(q=>[q.id, q]));
  const logs = state.answersLog || [];

  // Keep one entry per question (latest)
  const latest = new Map();
  logs.forEach(l => latest.set(l.id, l));

  const parts = [];
  (state.gameQuestions||[]).forEach(q=>{
    const log = latest.get(q.id) || { chosen: '', isCorrect: false };
    const prompt = (q.prompt && (q.prompt[state.lang] || q.prompt.en)) || '';
    const correct = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
    const expl = (q.explanation && (q.explanation[state.lang] || q.explanation.en)) || '';

    const your = (log.chosen === '__timeout__') ? UI[state.lang].timesUp : (log.chosen || '—');
    const correctText = correct.join(', ') || '—';
    const badgeClass = log.isCorrect ? 'badge good' : 'badge bad';
    const badgeLabel = log.isCorrect ? '✓' : '✕';

    parts.push(`
      <div class="review-item">
        <div class="review-head">
          <span class="${badgeClass}" aria-hidden="true">${badgeLabel}</span>
          <div class="review-q">${escapeHtml(prompt)}</div>
        </div>
        <div class="review-body">
          <div class="review-line"><span class="review-key">${escapeHtml(t.yourAnswer)}:</span> ${escapeHtml(your)}</div>
          <div class="review-line"><span class="review-key">${escapeHtml(t.correctAnswer)}:</span> ${escapeHtml(correctText)}</div>
          ${expl ? `<div class="review-expl">${escapeHtml(expl)}</div>` : ''}
        </div>
      </div>
    `);
  });

  return parts.join('');
}

function clearTimer(){
  if(state.timer){
    clearInterval(state.timer);
    state.timer = null;
  }
}

function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

function looksLikeSite(s){
  return /\b(museum|site|monument|palace|castle|cathedral|basilica)\b/i.test(String(s));
}

function escapeHtml(s){
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadRecent(key){
  try{
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v : [];
  }catch(e){
    return [];
  }
}

function loadLang(){
  return localStorage.getItem('corQuizLang') || 'en';
}

function saveLang(l){
  localStorage.setItem('corQuizLang', l);
}

function setActiveLangButton(){
  document.querySelectorAll('.lang-btn').forEach(b=>b.classList.remove('active'));
  const btn = document.querySelector(`.lang-btn[data-lang="${state.lang}"]`);
  if(btn) btn.classList.add('active');
}
