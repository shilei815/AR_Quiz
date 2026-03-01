/* app_full.js - full UI flow: list -> quiz -> results */
(() => {
  'use strict';

  // -------- State --------
  let books = {};            // id -> metadata
  let currentBookId = null;
  let currentQuiz = null;    // loaded questions JSON
  const answers = {};        // key -> selected index
  const state = { search: '' };

  // -------- DOM utils --------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const show = (el) => { if(el) el.classList.remove('hidden'); };
  const hide = (el) => { if(el) el.classList.add('hidden'); };
  const el = (tag, cls) => { const n = document.createElement(tag); if(cls) n.className = cls; return n; };

  // -------- Fetch --------
  async function fetchJSON(path){
    const res = await fetch(path, { cache:'no-store' });
    if(!res.ok) throw new Error(`HTTP ${res.status} while loading ${path}`);
    return await res.json();
  }
  async function loadBooks(){ books = await fetchJSON('data/books.json'); }
  async function loadQuestionsFor(id){
    const meta = books[id];
    if(!meta?.dataFile) throw new Error(`Missing dataFile for ${id}`);
    currentQuiz = await fetchJSON(meta.dataFile);
    return currentQuiz;
  }

  // -------- Render: List page --------
  function matchSearch(b, term){
    if(!term) return true;
    const t = term.toLowerCase();
    return (b.title||'').toLowerCase().includes(t) || (b.author||'').toLowerCase().includes(t);
  }

  function renderList(){
    const grid = $('#booksGrid');
    grid.innerHTML = '';
    const ids = Object.keys(books);
    const list = ids.filter(id => matchSearch(books[id], state.search));
    if(!list.length){
      const empty = el('div','center'); empty.textContent='No books found.'; grid.appendChild(empty); return;
    }
    for(const id of list){
      const b = books[id];
      const card = el('div','book-card');
      card.innerHTML = `
        <div class="book-icon">${b.icon || '📘'}</div>
        <div class="book-title">${b.title || id}</div>
        <div class="meta">${b.author || ''}</div>
        <div>
          <span class="stat">Grade: ${b.grade||'-'}</span>
          <span class="stat">Lexile: ${b.lexile||'-'}</span>
          <span class="stat">AR: ${b.arLevel||'-'}</span>
        </div>
        <div class="badge">${(b.totalQuestions ?? '-') + ' Questions'}</div>
      `;
      card.addEventListener('click', async () => {
        try {
          currentBookId = id;
          $('#quizTitle').textContent = b.title || id;
          $('#quizSub').textContent = b.author || '';
          answersClear();
          await loadQuestionsFor(id);
          renderQuiz();
          hide($('#listPage'));
          hide($('#resultsPage'));
          show($('#quizPage'));
          window.scrollTo({top:0,behavior:'smooth'});
        } catch (e) {
          alert('Failed to load questions: ' + e.message);
          console.error(e);
        }
      });
      grid.appendChild(card);
    }
  }

  // -------- Render: Quiz page --------
  function answersClear(){
    for(const k of Object.keys(answers)) delete answers[k];
  }
  function keyFor(si, qi){ return `s${si}q${qi}`; }

  function renderQuiz(){
    const container = $('#quizContent');
    container.innerHTML = '';
    if(!Array.isArray(currentQuiz?.sections)){ container.textContent = 'Invalid quiz format.'; return; }

    currentQuiz.sections.forEach((section, si) => {
      const sec = el('section','quiz-section');
      const h = el('h3'); h.textContent = section.title || `Section ${si+1}`;
      sec.appendChild(h);

      (section.questions||[]).forEach((q, qi) => {
        const card = el('div','q-card');
        const num = el('div'); num.style.fontWeight='700';
        num.textContent = `${qi+1}. ${q.text||''}`;
        card.appendChild(num);

        const choices = el('div','choices');
        (q.choices||[]).forEach((c, ci) => {
          const row = el('label','choice');
          const input = el('input'); input.type='radio'; input.name=keyFor(si,qi); input.value=ci;
          input.addEventListener('change', ()=> { answers[keyFor(si,qi)] = ci; });
          const span = el('span'); span.textContent = ` ${String.fromCharCode(65+ci)}) ${c}`;
          row.appendChild(input); row.appendChild(span);
          choices.appendChild(row);
        });
        card.appendChild(choices);
        sec.appendChild(card);
      });

      container.appendChild(sec);
    });
  }

  // -------- Results page --------
  function renderResults(){
    const meta = books[currentBookId];
    $('#resultsTitle').textContent = (meta?.title || currentBookId) + ' - Quiz Results';
    $('#resultsSub').textContent = meta?.author || '';

    let correct = 0, total = 0;
    const review = $('#review'); review.innerHTML = '';

    currentQuiz.sections.forEach((section, si) => {
      (section.questions||[]).forEach((q, qi) => {
        total += 1;
        const k = keyFor(si,qi);
        const picked = answers[k];
        if(typeof q.correct === 'number' && picked === q.correct) correct += 1;

        const box = el('div','q-card');
        const title = el('div'); title.style.fontWeight='700';
        title.textContent = `Question ${total}: ${q.text||''}`;
        box.appendChild(title);

        const your = el('div'); your.style.marginTop='6px';
        your.innerHTML = `<strong>Your Answer:</strong> ${picked!=null ? q.choices?.[picked] : 'No answer'} ${picked===q.correct ? '✅' : '❌'}`;
        box.appendChild(your);

        const corr = el('div'); corr.style.marginTop='4px';
        corr.innerHTML = `<strong>Correct Answer:</strong> ${q.choices?.[q.correct] ?? '-'}`;
        box.appendChild(corr);

        if(q.explanation){
          const exp = el('div'); exp.style.marginTop='8px'; exp.style.background='#eef2ff'; exp.style.padding='10px'; exp.style.borderRadius='10px';
          exp.innerHTML = `<em>Explanation:</em> ${q.explanation}`;
          box.appendChild(exp);
        }

        review.appendChild(box);
      });
    });

    $('#scoreBox').textContent = `${correct}/${total}`;
  }

  // -------- Wire events --------
  function wire(){
    $('#searchInput').addEventListener('input', (e)=>{ state.search = e.target.value||''; renderList(); });
    $('#clearBtn').addEventListener('click', ()=>{ state.search=''; $('#searchInput').value=''; renderList(); });
    $('#dataBtn').addEventListener('click', ()=>{
      alert('Data guide: Add/modify books in data/books.json; per-book questions live in data/questions/<book-id>.json');
    });
    $('#backToList').addEventListener('click', ()=>{ hide($('#quizPage')); show($('#listPage')); });
    $('#backToList2').addEventListener('click', ()=>{ hide($('#resultsPage')); show($('#listPage')); });

    $('#submitBtn').addEventListener('click', ()=>{
      renderResults();
      hide($('#quizPage'));
      show($('#resultsPage'));
      window.scrollTo({top:0,behavior:'smooth'});
    });
  }

  // -------- Boot --------
  (async function boot(){
    try{
      $('#booksGrid').innerHTML = '<div class="center">Loading books…</div>';
      await loadBooks();
      renderList();
      wire();
    }catch(e){
      console.error(e);
      $('#booksGrid').innerHTML = '<div class="center">Failed to load books: '+e.message+'</div>';
    }
  })();
})();