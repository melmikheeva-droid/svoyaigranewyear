// Новогодняя «Своя игра»: вся логика и ответы — в Supabase (supabase/game.sql).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const db = createClient('https://vyonjewptryppujoxraq.supabase.co', 'sb_publishable_xtrN63hQPhQMTk8QvmRjGg_Z9Xz89nm');
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const show = id => ['home','lobby','game','final','results'].forEach(s => $(s).classList.toggle('hidden', s !== id));
const hide = (id, v) => $(id).classList.toggle('hidden', v);
const msg = (id, t = '') => $(id).textContent = t;
const invite = new URLSearchParams(location.search).get('room');

// sessionStorage — чтобы разные вкладки могли быть разными участниками
let session = JSON.parse(sessionStorage.getItem('sg') || (!invite && localStorage.getItem('sg')) || 'null');
let snap = null, last = '', qKey = null;

function save(s) {
  session = s; last = '';
  for (const st of [sessionStorage, localStorage]) s ? st.setItem('sg', JSON.stringify(s)) : st.removeItem('sg');
}
async function rpc(name, args) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}
function notice(text) {
  const box = { home:'homeMessage', lobby:'lobbyMessage' }[snap?.status || 'home'];
  box ? msg(box, text) : snap.status === 'game' ? msg('answerStatus', text) : alert(text);
}
async function act(action, data = {}) {
  try {
    await rpc('sg_action', { p_code: session.code, p_token: session.token, p_action: action, p_data: data });
    await refresh();
    return true;
  } catch (e) { notice(e.message); return false; }
}
async function enter(name, args) {
  try { save(await rpc(name, args)); msg('homeMessage'); await refresh(); }
  catch (e) { msg('homeMessage', e.message); }
}
async function refresh() {
  if (!session) return;
  const mine = session;
  try {
    const data = await rpc('sg_snapshot', { p_code: mine.code, p_token: mine.token });
    if (mine !== session) return;
    const json = JSON.stringify(data);
    if (json !== last) { last = json; snap = data; render(); }
  } catch (e) {
    if (/Комната не найдена|Нет доступа/.test(e.message)) { save(null); snap = null; show('home'); msg('homeMessage', e.message); }
  }
}
const button = (label, cls, data) => `<button class="btn btn-small ${cls}" ${data}>${label}</button>`;
const verdict = (a, type) => a.ok !== undefined ? (a.ok ? '✓ верно' : '✗ неверно')
  : button('Верно', 'btn-gold', `data-act="${type}" data-id="${a.player}" data-ok="1"`) + button('Неверно', 'btn-danger', `data-act="${type}" data-id="${a.player}" data-ok=""`);

function render() {
  const s = snap, name = id => esc(s.players.find(p => p.id === id)?.name);
  if (s.status === 'lobby') {
    show('lobby');
    msg('roomCodeDisplay', session.code);
    $('inviteLink').value = `${location.origin}${location.pathname}?room=${session.code}`;
    $('lobbyPlayers').innerHTML = [0,1,2].map(i => `<div class="player-card"><strong>${esc(s.players[i]?.name || 'Ожидаем игрока…')}</strong><span>${s.players[i] ? 'Игрок' : 'Место свободно'}</span></div>`).join('');
    hide('startGameBtn', !s.host);
    $('startGameBtn').disabled = s.players.length !== 3;
    msg('lobbyMessage', s.host ? 'Вы ведущий. Игра начнётся, когда зайдут три игрока.' : 'Ждём, когда ведущий начнёт игру.');
  } else if (s.status === 'game') {
    show('game');
    $('scoreboard').innerHTML = s.players.map(p => `<div class="score-card"><strong>${esc(p.name)}${p.id === s.me ? ' (вы)' : ''}</strong><b>${p.score}</b></div>`).join('');
    msg('roundLabel', `РАУНД ${s.round}`);
    msg('roundTitle', s.round === 1 ? 'Разминка' : 'Основной раунд');
    $('questionBoard').style.gridTemplateColumns = `repeat(${s.categories.length}, minmax(0, 1fr))`;
    $('questionBoard').innerHTML = s.categories.map(c => `<div class="category-head">${esc(c)}</div>`).join('') +
      [0,1,2,3,4].map(qi => s.categories.map((_, ci) => {
        const key = `${s.round}-${ci}-${qi}`;
        return `<button class="q-cell" data-act="select" data-key="${key}" ${!s.host || s.q || s.used.includes(key) ? 'disabled' : ''}>${s.used.includes(key) ? '—' : (qi+1)*100}</button>`;
      }).join('')).join('');
    const q = s.q, mineA = q?.attempts.find(a => a.player === s.me);
    if (qKey !== (q?.key || null)) { qKey = q?.key || null; $('playerAnswer').value = ''; msg('answerStatus'); }
    msg('questionCategory', q?.category || (s.host ? 'Выберите вопрос' : 'Ведущий выбирает вопрос'));
    msg('questionValue', q ? `${q.value} очков` : '—');
    msg('questionText', q?.text || 'Вопрос появится здесь.');
    hide('answerArea', s.host || !q || q.revealed || !!mineA);
    if (mineA) msg('answerStatus', mineA.ok === undefined ? `Ваш ответ отправлен: ${mineA.text}` : mineA.ok ? 'Верно!' : 'Неверно.');
    hide('hostControls', !s.host);
    hide('closeQuestionBtn', !q);
    hide('revealBtn', !q || q.revealed);
    hide('decisionControls', true);
    $('hostAnswer').innerHTML = !q ? '' : s.host
      ? `Правильный ответ: <b>${esc(q.answer)}</b><hr>` + (q.attempts.map((a, i) => `<p>${i+1}. <b>${name(a.player)}</b>: ${esc(a.text)} ${verdict(a, 'judge')}</p>`).join('') || 'Пока нет ответов.')
      : '';
    if (!s.host && q?.revealed) { hide('hostControls', false); $('hostAnswer').innerHTML = `Правильный ответ: <b>${esc(q.answer)}</b>`; }
    for (const el of $('hostControls').querySelectorAll('.bonus-box, #skipBtn')) el.classList.toggle('hidden', !s.host);
    const chosen = $('bonusPlayer').value;
    $('bonusPlayer').innerHTML = s.players.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    if (chosen) $('bonusPlayer').value = chosen;
    document.querySelector('.host-log-panel').classList.toggle('hidden', !s.host);
    $('eventLog').innerHTML = s.events.map(e => `<div class="event-item">${new Date(e.at).toLocaleTimeString('ru-RU')} ${esc(e.text)}</div>`).join('');
  } else if (s.status === 'final') {
    show('final');
    msg('finalQuestion', s.final.text);
    const mineF = s.final.entries[s.me];
    hide('finalBetArea', s.host);
    $('lockFinalBtn').disabled = !!mineF;
    msg('lockFinalBtn', mineF ? 'Зафиксировано' : 'Зафиксировать ставку и ответ');
    $('finalBet').max = Math.max(0, s.players.find(p => p.id === s.me)?.score || 0);
    hide('finalHostArea', !s.host);
    msg('revealFinalBtn', 'Завершить игру и показать итоги');
    $('finalResults').innerHTML = !s.host ? '' : `<p>Правильный ответ: <b>${esc(s.final.answer)}</b></p>` + s.players.map(p => {
      const e = s.final.entries[p.id];
      return `<p><b>${esc(p.name)}</b> (${p.score}): ${e ? `${esc(e.text)}, ставка ${e.bet} ${verdict({ ...e, player: p.id }, 'judge_final')}` : 'ещё думает'}</p>`;
    }).join('');
  } else {
    show('results');
    $('podium').innerHTML = [...s.players].sort((a, b) => b.score - a.score).map((p, i) => `<div class="podium-card"><div>${'🥇🥈🥉'.match(/./gu)[i]}</div><strong>${esc(p.name)}</strong><b>${p.score}</b><span class="tiny">очков</span></div>`).join('');
  }
}

$('createRoomBtn').onclick = () => {
  const pin = prompt('Придумайте PIN ведущего (4–8 цифр):');
  if (pin) enter('sg_create', { p_pin: pin });
};
$('showJoinBtn').onclick = () => $('joinBox').classList.toggle('hidden');
$('joinBtn').onclick = () => enter('sg_join', { p_code: $('joinCode').value.trim(), p_name: $('joinName').value });
$('hostLoginBtn').onclick = () => {
  const pin = prompt('PIN ведущего:');
  if (pin) enter('sg_host_login', { p_code: $('joinCode').value.trim(), p_pin: pin });
};
$('copyInviteBtn').onclick = async () => { await navigator.clipboard.writeText($('inviteLink').value); msg('lobbyMessage', 'Ссылка скопирована.'); };
$('leaveRoomBtn').onclick = $('newGameBtn').onclick = () => { save(null); snap = null; msg('homeMessage'); show('home'); };
$('startGameBtn').onclick = () => act('start');
$('revealBtn').onclick = () => act('reveal');
$('closeQuestionBtn').onclick = () => act('close');
$('bonusBtn').onclick = () => act('bonus', { player: $('bonusPlayer').value });
$('skipBtn').onclick = () => confirm('Завершить этот раунд досрочно?') && act('next');
$('revealFinalBtn').onclick = () => confirm('Завершить игру? Неоценённые ставки не учтутся.') && act('finish');
$('submitAnswerBtn').onclick = () => act('answer', { text: $('playerAnswer').value });
$('lockFinalBtn').onclick = () => act('final', { text: $('finalAnswer').value, bet: Math.trunc(Number($('finalBet').value)) });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) act(b.dataset.act, { key: b.dataset.key, player: b.dataset.id, ok: !!b.dataset.ok });
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && snap?.me && snap.q && !snap.q.revealed) act('away');
});
if (invite) { $('joinCode').value = invite; hide('joinBox', false); }
(async function poll() { await refresh(); setTimeout(poll, 1200); })();
