// Draws the map. Loaded after the page, because the library is large.
import { AttributionControl, Map, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { UNKNOWN } from './map-colors.js';

setWorkerUrl(workerUrl);

const INDONESIA = [95, -11.1, 141.1, 6.1];
const BASE_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const INK = {
  light: {
    land: '#f3f1ec',
    water: '#d5dfe4',
    line: '#fbfaf7',
    outline: '#a29c91',
    text: '#1b1a17',
    halo: '#fbfaf7',
    select: '#c4501b',
  },
  dark: {
    land: '#1f2023',
    water: '#101418',
    line: '#121315',
    outline: '#605c55',
    text: '#ebe8e1',
    halo: '#121315',
    select: '#f39550',
  },
};
// The map has its own borders and names, and buildings hide the colours.
const HIDDEN_LAYERS = ['place', 'boundary', 'building'];
// A base map that does not answer must not keep the map empty.
const BASE_STYLE_TIMEOUT = 4000;
const LABEL_FONT = ['Noto Sans Regular'];

const collection = (features) => ({ type: 'FeatureCollection', features });

function adapt(layer, theme, locale) {
  if (layer.id === 'background') {
    return { ...layer, paint: { ...layer.paint, 'background-color': INK[theme].land } };
  }

  if (layer['source-layer'] === 'water' && layer.type === 'fill') {
    return { ...layer, paint: { ...layer.paint, 'fill-color': INK[theme].water } };
  }

  if (layer['source-layer'] === 'water_name') {
    const name = ['coalesce', ['get', `name:${locale}`], ['get', 'name:latin'], ['get', 'name']];

    return { ...layer, layout: { ...layer.layout, 'text-field': name } };
  }

  return layer;
}

// Without the base map, the shapes still work.
async function loadStyle(theme, locale) {
  try {
    const response = await fetch(BASE_STYLES[theme], { signal: AbortSignal.timeout(BASE_STYLE_TIMEOUT) });

    if (!response.ok) {
      throw new Error(`Base map: ${response.status}`);
    }

    const style = await response.json();

    return {
      ...style,
      layers: style.layers
        .filter((layer) => !HIDDEN_LAYERS.includes(layer['source-layer']))
        .map((layer) => adapt(layer, theme, locale)),
    };
  } catch (error) {
    console.warn(error);

    return {
      version: 8,
      sources: {},
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': INK[theme].land } }],
    };
  }
}

export async function createMap(container, { theme, labels, provinces, onHover, onPick }) {
  const map = new Map({
    container,
    style: await loadStyle(theme, labels.locale),
    bounds: INDONESIA,
    fitBoundsOptions: { padding: 16 },
    maxBounds: [60, -55, 176, 50],
    maxZoom: 11,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: false,
    locale: {
      'NavigationControl.ZoomIn': labels.zoomIn,
      'NavigationControl.ZoomOut': labels.zoomOut,
      'Map.Title': labels.mapLabel,
    },
  });
  // `cities` and `colors` have what the reader chose; `provinces` are the borders, which never change.
  let scene = { cities: [], colors: {}, selected: '' };
  let hovered = '';

  map.touchZoomRotate.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right');

  function draw() {
    const shapes = collection(
      provinces.map((shape) => ({
        ...shape,
        properties: { ...shape.properties, color: scene.colors[shape.properties.code] },
      })),
    );
    const points = collection(
      scene.cities.map(({ point, ...properties }) => ({
        type: 'Feature',
        properties,
        geometry: { type: 'Point', coordinates: point },
      })),
    );

    if (map.getSource('provinces')) {
      map.getSource('provinces').setData(shapes);
      map.getSource('cities').setData(points);
    } else {
      addLayers(shapes, points, INK[theme]);
    }

    map.setFilter('selected', ['==', ['get', 'code'], scene.selected]);
  }

  function addLayers(shapes, points, ink) {
    // The shapes go under the names of the seas.
    const above = map.getStyle().layers.find(({ type }) => type === 'symbol')?.id;
    const radius = (extra) => ['interpolate', ['linear'], ['zoom'], 3, 4 + extra, 5, 6.5 + extra, 8, 10 + extra];
    const ring = (id, color) => ({
      id,
      type: 'circle',
      source: 'cities',
      filter: ['==', ['get', 'code'], ''],
      paint: {
        'circle-radius': radius(3),
        'circle-opacity': 0,
        'circle-stroke-color': color,
        'circle-stroke-width': 2.5,
      },
    });

    map.addSource('provinces', { type: 'geojson', data: shapes, tolerance: 0.2, attribution: labels.attribution });
    map.addSource('cities', { type: 'geojson', data: points });
    map.addLayer(
      {
        id: 'fill',
        type: 'fill',
        source: 'provinces',
        paint: { 'fill-color': ['coalesce', ['get', 'color'], UNKNOWN[theme]], 'fill-opacity': 0.55 },
      },
      above,
    );
    map.addLayer(
      {
        id: 'line',
        type: 'line',
        source: 'provinces',
        paint: { 'line-color': ink.line, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 10, 1.5] },
      },
      above,
    );
    map.addLayer({
      id: 'cities',
      type: 'circle',
      source: 'cities',
      paint: {
        'circle-radius': radius(0),
        'circle-color': ['get', 'color'],
        'circle-stroke-color': ink.halo,
        'circle-stroke-width': 1.5,
      },
    });
    // A finger needs a bigger target than the dot.
    map.addLayer({
      id: 'targets',
      type: 'circle',
      source: 'cities',
      paint: { 'circle-radius': radius(6), 'circle-opacity': 0 },
    });
    map.addLayer(ring('hovered', ink.outline));
    map.addLayer(ring('selected', ink.select));

    // The letters come with the base map.
    if (map.getStyle().glyphs) {
      map.addLayer({
        id: 'names',
        type: 'symbol',
        source: 'cities',
        minzoom: 5,
        layout: {
          'text-field': ['get', 'text'],
          'text-font': LABEL_FONT,
          'text-size': 12,
          'text-max-width': 9,
          'text-anchor': 'top',
          'text-offset': [0, 0.9],
        },
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.5 },
      });
    }
  }

  function hover(code) {
    if (code !== hovered) {
      hovered = code;
      map.getCanvas().style.cursor = code ? 'pointer' : '';

      if (map.getLayer('hovered')) {
        map.setFilter('hovered', ['==', ['get', 'code'], code]);
      }
    }
  }

  map.on('style.load', draw);
  // Two dots can be close together, so the nearest one counts.
  function nearest({ features, point }) {
    const distance = ({ geometry }) => {
      const { x, y } = map.project(geometry.coordinates);

      return Math.hypot(x - point.x, y - point.y);
    };

    return features.toSorted((a, b) => distance(a) - distance(b))[0].properties.code;
  }

  map.on('mousemove', 'targets', (event) => {
    hover(nearest(event));
    onHover(hovered, event.point);
  });
  map.on('mouseleave', 'targets', () => {
    hover('');
    onHover('', null);
  });
  map.on('click', (event) => {
    const features = map.getLayer('targets') ? map.queryRenderedFeatures(event.point, { layers: ['targets'] }) : [];

    onPick(features.length ? nearest({ features, point: event.point }) : '');
  });

  return {
    show(next) {
      scene = next;

      // Before the style is there, `style.load` draws the newest scene.
      if (map.isStyleLoaded() || map.getSource('provinces')) {
        draw();
      }
    },
    flyTo(point) {
      if (!map.getBounds().contains(point)) {
        map.easeTo({ center: point });
      }
    },
    async setTheme(next) {
      theme = next;

      const style = await loadStyle(next, labels.locale);

      // The reader can change the theme again before the style is there.
      if (theme === next) {
        map.setStyle(style, { diff: false });
      }
    },
    remove: () => map.remove(),
  };
}
