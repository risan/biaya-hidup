// The map of a page, for the two explorers: it follows the theme, and says when the browser cannot draw it.
import { onMounted, onUnmounted, ref, watch } from 'vue';

export function useMap({ canvas, scene, labels, onHover, onPick }) {
  const theme = ref('light');
  const noMap = ref(false);
  let map = null;
  let darkMode = null;

  const currentTheme = () => document.documentElement.dataset.theme ?? (darkMode.matches ? 'dark' : 'light');

  function syncTheme() {
    if (theme.value !== currentTheme()) {
      theme.value = currentTheme();
      map?.setTheme(theme.value);
    }
  }

  const show = () => map?.show(scene.value);

  onMounted(async () => {
    watch(scene, show);
    darkMode = matchMedia('(prefers-color-scheme: dark)');
    theme.value = currentTheme();
    darkMode.addEventListener('change', syncTheme);
    window.addEventListener('themechange', syncTheme);

    try {
      const { createMap } = await import('./map-canvas.js');
      const firstTheme = theme.value;

      map = await createMap(canvas.value, { theme: firstTheme, labels, onHover, onPick });
      show();

      if (theme.value !== firstTheme) {
        map.setTheme(theme.value);
      }
    } catch (error) {
      // Without WebGL there is no map, but the list works. Any other reason is a defect.
      if (error.name === 'GPUInitializationError') {
        console.warn(error);
      } else {
        reportError(error);
      }

      noMap.value = true;
    }
  });
  onUnmounted(() => {
    darkMode.removeEventListener('change', syncTheme);
    window.removeEventListener('themechange', syncTheme);
    map?.remove();
  });

  return { theme, noMap, flyTo: (point) => map?.flyTo(point) };
}

// The tip stays inside the map.
export const tipSides = (point, canvas) => ({
  'is-right': point.x < 250,
  'is-above': point.y > canvas.clientHeight - 170,
});
