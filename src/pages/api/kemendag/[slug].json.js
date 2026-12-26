import { history } from '../../../lib/latest.js';
import { inMinistry, ministry } from '../../../lib/ministry.js';

export const getStaticPaths = () => [
  { params: { slug: 'indonesia' }, props: { code: null } },
  ...ministry.regions.filter(inMinistry).map(({ slug, code }) => ({ params: { slug }, props: { code } })),
];

export const GET = ({ props }) => Response.json(history(ministry, props.code));
