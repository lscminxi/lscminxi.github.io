(() => {
  'use strict';
  const picker = document.querySelector('#color-picker');
  const hex = document.querySelector('#color-hex');
  const status = document.querySelector('#status');
  let timer, request = 0, edited = false;
  function setFields(color) { picker.value = color; hex.value = color.toUpperCase(); }
  async function apply(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) { status.textContent = '请输入有效的颜色，例如 #5CECFF。'; return; }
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
  hex.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); clearTimeout(timer); apply(hex.value.trim()); } });
  document.querySelector('#reset-color').addEventListener('click', () => { clearTimeout(timer); apply('#5cecff'); });
  document.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => { clearTimeout(timer); apply(button.dataset.color); }));
  window.colorSettings.get().then(color => { if (!edited) setFields(color); }).catch(() => { status.textContent = '无法读取颜色设置。'; });
})();
