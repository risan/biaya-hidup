import { bank } from '../../../lib/data.js';
import { history } from '../../../lib/latest.js';

export const getStaticPaths = () => [
  { params: { slug: 'indonesia' }, props: { code: null } },
  ...bank.regions.map(({ slug, code }) => ({ params: { slug }, props: { code } })),
];

export const GET = ({ props }) => Response.json(history(bank, props.code));
