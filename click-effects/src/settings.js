(() => {
  'use strict';
  const picker = document.querySelector('#color-picker');
  const hex = document.querySelector('#color-hex');
  const status = document.querySelector('#status');
  const mode = document.querySelector('#color-mode');
  let modeEdited = false;
  let timer, request = 0, edited = false;
  function setFields(color) { picker.value = color; hex.value = color.toUpperCase(); }
  async function apply(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) { status.textContent = '请输入有效的颜色，例如 #4CA7FF。'; return; }
    edited = true;
    const current = ++request;
    setFields(color); status.textContent = '正在保存…';
    try {
      await window.colorSettings.set(color);
      if (current === request) status.textContent = '颜色已应用并保存到本机。';
    } catch {
      if (current === request) status.textContent = '保存失败，请检查本机设置目录是否可写。';
    }
  }
  picker.addEventListener('input', () => { edited = true; setFields(picker.value); clearTimeout(timer); timer = setTimeout(() => apply(picker.value), 100); });
  document.querySelector('#apply-color').addEventListener('click', () => { clearTimeout(timer); apply(hex.value.trim()); });
  hex.addEventListener('input', () => { edited = true; });
  hex.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); clearTimeout(timer); apply(hex.value.trim()); } });
  document.querySelector('#reset-color').addEventListener('click', () => { clearTimeout(timer); apply('#4ca7ff'); });
  document.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => { clearTimeout(timer); apply(button.dataset.color); }));
  mode.addEventListener('change', async () => {
    modeEdited = true; const current = ++request;
    status.textContent = '正在保存…';
    try { await window.colorSettings.setMode(mode.value); if (current === request) status.textContent = '映射方式已应用并保存到本机。'; }
    catch { if (current === request) { status.textContent = '保存失败，请检查本机设置目录是否可写。'; window.colorSettings.getMode().then(value => { if (current === request) mode.value = value; }).catch(() => {}); } }
  });
  window.colorSettings.getMode().then(value => { if (!modeEdited) mode.value = value; }).catch(() => { status.textContent = '无法读取颜色映射设置。'; });
  window.colorSettings.get().then(color => { if (!edited) setFields(color); }).catch(() => { status.textContent = '无法读取颜色设置。'; });
})();
