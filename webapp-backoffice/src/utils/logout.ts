import { signOut } from 'next-auth/react';

export const logout = async () => {
	const response = await fetch('/api/auth/proconnect-logout', {
		method: 'POST'
	}).catch(() => null);

	if (!response?.ok) return signOut({ callbackUrl: '/login' });

	const { url } = await response.json();
	window.location.href = url;
};
