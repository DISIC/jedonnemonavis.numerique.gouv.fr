import { Client as ElkClient } from '@elastic/elasticsearch';
import fs from 'fs';
import path from 'path';

const elkClientSingleton = () => {
	const caCrtPath = path.resolve(process.cwd(), './certs/ca/ca.crt');
	const tlsOptions = fs.existsSync(caCrtPath)
		? {
				ca: fs.readFileSync(caCrtPath),
				rejectUnauthorized: false
			}
		: {
				rejectUnauthorized: false
			};

	return new ElkClient({
		node: process.env.ES_ADDON_URI as string,
		auth: {
			username: process.env.ES_ADDON_USER as string,
			password: process.env.ES_ADDON_PASSWORD as string
		},
		tls: tlsOptions
	});
};

declare const globalThis: {
	elkGlobal: ReturnType<typeof elkClientSingleton>;
} & typeof global;

const elkClient = globalThis.elkGlobal ?? elkClientSingleton();

export default elkClient;

if (process.env.NODE_ENV !== 'production') globalThis.elkGlobal = elkClient;
