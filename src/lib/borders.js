// The borders for the map. Runs in the browser.
import { feature } from 'topojson-client';
import provinces from '../../data/borders/provinces.json?url';
import regencies from '../../data/borders/regencies.json?url';

const files = { provinces, regencies };

export async function loadBorders(name) {
  const response = await fetch(files[name]);

  if (!response.ok) {
    throw new Error(`Borders: ${response.status}`);
  }

  const topology = await response.json();

  return feature(topology, topology.objects[name]).features;
}
