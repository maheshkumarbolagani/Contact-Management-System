const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'contact_management',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Test DB connection on startup
pool.getConnection()
  .then(conn => {
    console.log('✅ Connected to MySQL database: contact_management');
    conn.release();
  })
  .catch(err => {
    console.error('❌ MySQL connection failed:', err.message);
    console.error('   Make sure you have run contact_management_system.sql in MySQL Workbench first!');
  });

// ============================================================
// API ROUTES
// ============================================================

// ---- Dashboard Stats ----
app.get('/api/dashboard', async (req, res) => {
  try {
    const [contacts] = await pool.query('SELECT COUNT(*) as count FROM Contacts');
    const [groups] = await pool.query('SELECT COUNT(*) as count FROM ContactGroups');
    const [interactions] = await pool.query('SELECT COUNT(*) as count FROM Interactions');
    const [recentInteractions] = await pool.query(
      `SELECT i.*, CONCAT(c.first_name, ' ', c.last_name) as contact_name 
       FROM Interactions i 
       JOIN Contacts c ON i.contact_id = c.contact_id 
       ORDER BY i.interaction_date DESC LIMIT 5`
    );
    const [groupStats] = await pool.query(
      `SELECT cg.group_name, COUNT(cgm.contact_id) as contact_count
       FROM ContactGroups cg
       LEFT JOIN ContactGroupMapping cgm ON cg.group_id = cgm.group_id
       GROUP BY cg.group_id, cg.group_name`
    );

    res.json({
      totalContacts: contacts[0].count,
      totalGroups: groups[0].count,
      totalInteractions: interactions[0].count,
      recentInteractions,
      groupStats
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Contacts CRUD ----
app.get('/api/contacts', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, GROUP_CONCAT(cg.group_name SEPARATOR ', ') as \`groups\`
       FROM Contacts c
       LEFT JOIN ContactGroupMapping cgm ON c.contact_id = cgm.contact_id
       LEFT JOIN ContactGroups cg ON cgm.group_id = cg.group_id
       GROUP BY c.contact_id
       ORDER BY c.last_name ASC, c.first_name ASC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contacts/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM Contacts WHERE contact_id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contact not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contacts', async (req, res) => {
  try {
    const { first_name, last_name, email, phone, address, group_id } = req.body;
    const [maxId] = await pool.query('SELECT IFNULL(MAX(contact_id), 0) + 1 as newId FROM Contacts');
    const newId = maxId[0].newId;

    await pool.query(
      'INSERT INTO Contacts (contact_id, first_name, last_name, email, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      [newId, first_name, last_name, email, phone, address]
    );

    if (group_id) {
      const [maxMap] = await pool.query('SELECT IFNULL(MAX(mapping_id), 0) + 1 as newId FROM ContactGroupMapping');
      await pool.query(
        'INSERT INTO ContactGroupMapping (mapping_id, contact_id, group_id) VALUES (?, ?, ?)',
        [maxMap[0].newId, newId, group_id]
      );
    }

    res.status(201).json({ message: 'Contact created', contact_id: newId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/contacts/:id', async (req, res) => {
  try {
    const { first_name, last_name, email, phone, address } = req.body;
    await pool.query(
      'UPDATE Contacts SET first_name=?, last_name=?, email=?, phone=?, address=? WHERE contact_id=?',
      [first_name, last_name, email, phone, address, req.params.id]
    );
    res.json({ message: 'Contact updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/contacts/:id', async (req, res) => {
  try {
    const id = req.params.id;
    await pool.query('DELETE FROM Interactions WHERE contact_id = ?', [id]);
    await pool.query('DELETE FROM ContactGroupMapping WHERE contact_id = ?', [id]);
    await pool.query('DELETE FROM Contacts WHERE contact_id = ?', [id]);
    res.json({ message: 'Contact deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Groups ----
app.get('/api/groups', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT cg.*, COUNT(cgm.contact_id) as member_count
       FROM ContactGroups cg
       LEFT JOIN ContactGroupMapping cgm ON cg.group_id = cgm.group_id
       GROUP BY cg.group_id`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/groups', async (req, res) => {
  try {
    const { group_name, description } = req.body;
    const [maxId] = await pool.query('SELECT IFNULL(MAX(group_id), 0) + 1 as newId FROM ContactGroups');
    await pool.query(
      'INSERT INTO ContactGroups (group_id, group_name, description) VALUES (?, ?, ?)',
      [maxId[0].newId, group_name, description]
    );
    res.status(201).json({ message: 'Group created', group_id: maxId[0].newId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/groups/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM ContactGroupMapping WHERE group_id = ?', [req.params.id]);
    await pool.query('DELETE FROM ContactGroups WHERE group_id = ?', [req.params.id]);
    res.json({ message: 'Group deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Contact Group Mapping ----
app.post('/api/contacts/:id/groups', async (req, res) => {
  try {
    const { group_id } = req.body;
    const [maxMap] = await pool.query('SELECT IFNULL(MAX(mapping_id), 0) + 1 as newId FROM ContactGroupMapping');
    await pool.query(
      'INSERT INTO ContactGroupMapping (mapping_id, contact_id, group_id) VALUES (?, ?, ?)',
      [maxMap[0].newId, req.params.id, group_id]
    );
    res.status(201).json({ message: 'Contact added to group' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Interactions ----
app.get('/api/interactions', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT i.*, CONCAT(c.first_name, ' ', c.last_name) as contact_name
       FROM Interactions i
       JOIN Contacts c ON i.contact_id = c.contact_id
       ORDER BY i.interaction_date DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contacts/:id/interactions', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM Interactions WHERE contact_id = ? ORDER BY interaction_date DESC',
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/interactions', async (req, res) => {
  try {
    const { contact_id, interaction_type, interaction_date, notes } = req.body;
    const [maxId] = await pool.query('SELECT IFNULL(MAX(interaction_id), 0) + 1 as newId FROM Interactions');
    await pool.query(
      'INSERT INTO Interactions (interaction_id, contact_id, interaction_type, interaction_date, notes) VALUES (?, ?, ?, ?, ?)',
      [maxId[0].newId, contact_id, interaction_type, interaction_date, notes]
    );
    res.status(201).json({ message: 'Interaction logged', interaction_id: maxId[0].newId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Audit Log ----
app.get('/api/audit-log', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM AuditLog ORDER BY action_timestamp DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Contact Overview View ----
app.get('/api/views/contact-overview', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM ContactOverview');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Search ----
app.get('/api/search', async (req, res) => {
  try {
    const { q } = req.query;
    const searchTerm = `%${q}%`;
    const [rows] = await pool.query(
      `SELECT c.*, GROUP_CONCAT(cg.group_name SEPARATOR ', ') as \`groups\`
       FROM Contacts c
       LEFT JOIN ContactGroupMapping cgm ON c.contact_id = cgm.contact_id
       LEFT JOIN ContactGroups cg ON cgm.group_id = cg.group_id
       WHERE c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?
       GROUP BY c.contact_id`,
      [searchTerm, searchTerm, searchTerm, searchTerm]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Contact Management System running at http://localhost:${PORT}`);
});
