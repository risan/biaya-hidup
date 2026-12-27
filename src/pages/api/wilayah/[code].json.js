import { doorJson, doorRegions } from '../../../lib/door.js';

export const getStaticPaths = () => doorRegions.map((region) => ({ params: { code: region.code }, props: { region } }));

export const GET = ({ props }) => Response.json(doorJson(props.region));
