import { randomBytes } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getToken } from 'next-auth/jwt';
import { authOptions } from '@/src/pages/api/auth/[...nextauth]';
import { buildProConnectLogoutUrl } from '@/src/utils/proconnect';

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse<{ url: string }>
) {
	if (req.method !== 'POST') {
		res.setHeader('Allow', 'POST');
		return res.status(405).end();
	}

	const token = await getToken({ req, secret: process.env.JWT_SECRET });
	const { name, options } = authOptions.cookies!.sessionToken!;
	const sessionCookies = Object.keys(req.cookies).filter(
		cookie => cookie === name || cookie.startsWith(`${name}.`)
	);

	res.setHeader(
		'Set-Cookie',
		sessionCookies.map(
			cookie =>
				`${cookie}=; Path=${options.path}; Max-Age=0; HttpOnly; SameSite=Lax${options.secure ? '; Secure' : ''}`
		)
	);

	res.status(200).json({
		url: token?.id_token
			? buildProConnectLogoutUrl(
					token.id_token,
					randomBytes(16).toString('hex')
				)
			: '/login'
	});
}
