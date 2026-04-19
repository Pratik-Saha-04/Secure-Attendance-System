import cron from 'node-cron';
import { classroomsCollection } from './database.js';
import { generateAttendanceReport } from '../services/pdfGenerator.js';

export function initScheduler() {
  console.log('Initializing Attendance Report Scheduler...');

  // Schedule: Every Friday at 17:00 (5:00 PM)
  // Cron: minute hour day-of-month month day-of-week
  cron.schedule('0 17 * * 5', async () => {
    console.log('Running Weekly Attendance Report Job...');
    
    try {
      const classroomsSnapshot = await classroomsCollection.get();
      
      for (const doc of classroomsSnapshot.docs) {
        console.log(`Generating report for classroom: ${doc.id}`);
        await generateAttendanceReport(doc.id);
      }
      
      console.log('Weekly Attendance Report Job completed successfully.');
    } catch (error) {
      console.error('Weekly Attendance Report Job failed:', error);
    }
  });

  // For testing purposes, you could add a more frequent job or a manual trigger
  // cron.schedule('*/5 * * * *', () => { console.log('Scheduler heartbeat...'); });
}
