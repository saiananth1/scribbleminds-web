import { sweepJobs } from '../src/office/server/jobs.ts';

// Scheduled temp-file cleanup for Office conversion jobs (Ticket 10).
// Run on a schedule (for example Hostinger cron) so expired uploads, results,
// and abandoned jobs never accumulate. Safe to re-run: sweeping is idempotent.
const { deleted, requeued } = await sweepJobs(Date.now());
console.log(`Deleted ${deleted} expired Office job objects; requeued ${requeued} stranded jobs.`);
