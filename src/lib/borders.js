// The province borders for the map. Runs in the browser.
import { feature } from 'topojson-client';

export async function loadProvinces() {
  const { default: topology } = await import('../../data/borders/provinces.json');

  return feature(topology, topology.objects.provinces).features;
}
