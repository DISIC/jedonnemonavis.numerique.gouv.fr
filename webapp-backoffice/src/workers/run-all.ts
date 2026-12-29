import { startAlertWorker } from './alert-worker';
import { startExportWorker } from './export-worker';
import { startNotifMailsWorker } from './notif-mails-worker';
import { registerShutdownHandlers, startHealthServer } from './shared';

startAlertWorker();
startExportWorker();
startNotifMailsWorker();
startHealthServer('workers');
registerShutdownHandlers();
