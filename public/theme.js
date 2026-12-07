// Runs before the first paint (blocking, in <head>) so a dark theme never flashes light on load.
// Mirrors initialState() in src/App.tsx. External file because the CSP forbids inline scripts.
try {
  var saved = JSON.parse(localStorage.getItem('salah-personal-hq-v1') || 'null');
  var theme = saved && typeof saved.theme === 'string' ? saved.theme
    : saved === null && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
} catch (e) { /* storage blocked: the app sets the theme once it starts */ }
