// Settings screen
import { $, S, app, bindLangSelect, esc, go, langSelect, resetState, save, setLang, t } from './core.js';
import { onboardStep, resetOnboard } from './onboard.js';

/* ---------- settings ---------- */
export function renderSettings() {
  app.innerHTML = `
    <h1>${esc(t('settings'))}</h1>
    <div class="card"><h3>${esc(t('language'))}</h3>${langSelect('setLang')}</div>
    <div class="card">
      <h3>${esc(t('poseModel'))}</h3>
      <p class="small muted">${esc(t('poseModelSub'))}</p>
      <select id="model"><option value="lite">${esc(t('modelFast'))}</option><option value="full">${esc(t('modelAccurate'))}</option></select>
    </div>
    <div class="card row"><div><h3>${esc(t('voiceCount'))}</h3><p class="small muted">${esc(t('voiceSub'))}</p></div><span class="spacer"></span>
      <input type="checkbox" id="voice" style="width:24px;height:24px" aria-label="${esc(t('voiceCount'))}"></div>
    <div class="card">
      <h3>${esc(t('startOver'))}</h3><p class="small muted">${esc(t('startOverSub'))}</p>
      <div class="row wrap"><button id="redo">${esc(t('redo'))}</button><button id="reset">${esc(t('reset'))}</button></div>
    </div>
    <div class="card small muted">
      <b>${esc(t('privacyLabel'))}</b> ${esc(t('privacy'))}<br><br>
      <b>${esc(t('safetyLabel'))}</b> ${esc(t('safetyShort'))}
    </div>`;
  bindLangSelect('setLang');
  $('#model').value = S.settings.model;
  $('#voice').checked = S.settings.voice;
  $('#model').onchange = (e) => { S.settings.model = e.target.value; save(); };
  $('#voice').onchange = (e) => { S.settings.voice = e.target.checked; save(); };
  $('#redo').onclick = () => { S.onboarded = false; save(); onboardStep = 0; go('onboard'); };
  $('#reset').onclick = (e) => {
    // in-page confirm (browser dialogs are blocked in some embeds)
    if (e.target.dataset.armed !== '1') {
      e.target.dataset.armed = '1'; e.target.textContent = t('resetConfirm');
      e.target.style.background = 'var(--bad)'; e.target.style.color = '#fff';
      return;
    }
    const lang = S.settings.lang;
    resetState(lang); resetOnboard(); go('onboard');
  };
}
