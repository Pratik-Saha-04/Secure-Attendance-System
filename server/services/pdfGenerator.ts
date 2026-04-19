import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { attendanceLogsCollection, classroomsCollection, usersCollection } from '../core/database.js';
import { subDays, startOfDay, endOfDay, format } from 'date-fns';

export async function generateAttendanceReport(classroomId: string) {
  try {
    const classroomDoc = await classroomsCollection.doc(classroomId).get();
    if (!classroomDoc.exists) throw new Error('Classroom not found');
    const classroomData = classroomDoc.data()!;

    const sevenDaysAgo = subDays(new Date(), 7);
    const logsSnapshot = await attendanceLogsCollection
      .where('classroom_id', '==', classroomId)
      .where('timestamp', '>=', sevenDaysAgo.toISOString())
      .orderBy('timestamp', 'desc')
      .get();

    const logs = logsSnapshot.docs.map(doc => doc.data());

    // Calculate attendance percentage per student
    // For simplicity, we'll assume 5 expected sessions in the last 7 days
    const studentStats: Record<string, { name: string, count: number }> = {};
    
    // We need student names, so let's fetch students
    const studentsSnapshot = await usersCollection.where('role', '==', 'student').get();
    const studentsMap: Record<string, string> = {};
    studentsSnapshot.docs.forEach(doc => {
      studentsMap[doc.id] = (doc.data() as any).name;
    });

    logs.forEach((log: any) => {
      if (!studentStats[log.student_id]) {
        studentStats[log.student_id] = { name: studentsMap[log.student_id] || 'Unknown', count: 0 };
      }
      studentStats[log.student_id].count++;
    });

    const doc = new PDFDocument({ margin: 50 });
    const fileName = `report_${classroomId}_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
    const reportsDir = path.join(process.cwd(), 'reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }
    const filePath = path.join(reportsDir, fileName);
    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    // Header
    doc.fontSize(20).text('Weekly Attendance Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(14).text(`Classroom: ${classroomData.name}`);
    doc.text(`Period: ${format(sevenDaysAgo, 'MMM dd')} - ${format(new Date(), 'MMM dd, yyyy')}`);
    doc.moveDown();

    // Table Header
    const tableTop = 200;
    const itemHeight = 25;
    
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Student ID', 50, tableTop);
    doc.text('Name', 150, tableTop);
    doc.text('Sessions', 300, tableTop);
    doc.text('Attendance %', 400, tableTop);
    doc.text('Status', 500, tableTop);

    doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

    // Table Content
    let currentY = tableTop + 25;
    const expectedSessions = 5;

    Object.entries(studentStats).forEach(([studentId, stats]) => {
      const percentage = (stats.count / expectedSessions) * 100;
      const isLow = percentage < 75;

      if (isLow) doc.fillColor('red');
      else doc.fillColor('black');

      doc.font('Helvetica');
      doc.text(studentId.substring(0, 8) + '...', 50, currentY);
      doc.text(stats.name, 150, currentY);
      doc.text(stats.count.toString(), 300, currentY);
      doc.text(`${percentage.toFixed(1)}%`, 400, currentY);
      doc.text(isLow ? 'CRITICAL' : 'OK', 500, currentY);

      currentY += itemHeight;

      // Add new page if needed
      if (currentY > 700) {
        doc.addPage();
        currentY = 50;
      }
    });

    doc.end();

    return new Promise((resolve, reject) => {
      stream.on('finish', () => resolve(filePath));
      stream.on('error', reject);
    });
  } catch (error) {
    console.error('Error generating report:', error);
    throw error;
  }
}
