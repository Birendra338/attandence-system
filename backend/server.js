const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// Health check for hosting platforms (e.g. Render)
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Add student
app.post('/api/students', async (req, res) => {
  try {
    const { roll_no, name, class_name } = req.body;
    if (!roll_no || !name || !class_name) {
      return res.status(400).json({ error: 'roll_no, name, and class_name are required' });
    }
    const cleanRoll = String(roll_no).trim();
    const cleanName = String(name).trim();
    const cleanClass = String(class_name).trim();

    const [result] = await pool.execute(
      'INSERT INTO students (roll_no, name, class_name) VALUES (?, ?, ?)',
      [cleanRoll, cleanName, cleanClass]
    );
    res.status(201).json({
      id: result.insertId,
      roll_no: cleanRoll,
      name: cleanName,
      class_name: cleanClass,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Roll number already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Get all students
app.get('/api/students', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM students ORDER BY roll_no ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark / update attendance
app.post('/api/attendance', async (req, res) => {
  try {
    const { student_id, attendance_date, status } = req.body;
    if (!student_id || !attendance_date || !['Present', 'Absent'].includes(status)) {
      return res.status(400).json({ error: 'Invalid attendance payload' });
    }
    await pool.execute(
      `INSERT INTO attendance (student_id, attendance_date, status)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      [student_id, attendance_date, status]
    );
    res.json({ message: 'Attendance saved' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Attendance report with percentage
app.get('/api/attendance/report', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT
        s.id,
        s.roll_no,
        s.name,
        s.class_name,
        COUNT(a.id) AS total_days,
        SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) AS present_days,
        ROUND(
          COALESCE(SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(a.id), 0), 0),
          2
        ) AS attendance_percent
      FROM students s
      LEFT JOIN attendance a ON s.id = a.student_id
      GROUP BY s.id, s.roll_no, s.name, s.class_name
      ORDER BY s.roll_no ASC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
