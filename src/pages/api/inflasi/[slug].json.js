import { COUNTRY, inflationHistory, inflationPlaces } from '../../../lib/inflation.js';

export const getStaticPaths = () => [
  { params: { slug: 'indonesia' }, props: { code: COUNTRY } },
  ...inflationPlaces.map(({ slug, code }) => ({ params: { slug }, props: { code } })),
];

export const GET = ({ props }) => Response.json(inflationHistory(props.code));
