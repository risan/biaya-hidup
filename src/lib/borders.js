// The borders for the map. Runs in the browser.
import { feature } from 'topojson-client';

const files = {
  provinces: () => import('../../data/borders/provinces.json'),
  regencies: () => import('../../data/borders/regencies.json'),
};

export async function loadBorders(name) {
  const { default: topology } = await files[name]();

  return feature(topology, topology.objects[name]).features;
}
